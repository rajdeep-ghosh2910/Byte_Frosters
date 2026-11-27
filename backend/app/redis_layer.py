from __future__ import annotations

import json
import time
import uuid
from typing import Any, Dict, List, Optional

import fakeredis.aioredis
import redis.asyncio as aioredis

from .config import REDIS_URL

# Atomic Lua script to release a lock ONLY if its owner/lock_id matches
_RELEASE_LOCK_LUA = """
local val = redis.call("GET", KEYS[1])
if not val then
  return 0
end
local decoded = cjson.decode(val)
if decoded["holderId"] == ARGV[1] and (ARGV[2] == "" or decoded["lockId"] == ARGV[2]) then
  return redis.call("DEL", KEYS[1])
end
return -1
"""


class RedisLiveLayer:
    """
    Redis layer powering:
    1) Atomic temporary slot locks (`SET ... NX EX`) with TTL auto-expiry
    2) Live parking availability hashes (`parkview:availability:{location_id}`)
    3) Pub/Sub event broadcasting (`parkview:events`) for horizontal WebSocket fan-out
    """

    EVENTS_CHANNEL = "parkview:events"

    def __init__(self) -> None:
        self.client: Optional[aioredis.Redis] = None
        self.backend_kind: str = "uninitialized"

    async def connect(self) -> None:
        if REDIS_URL:
            try:
                client = aioredis.from_url(REDIS_URL, decode_responses=True)
                await client.ping()
                self.client = client
                self.backend_kind = "redis"
                return
            except Exception:
                pass

        # In-process Redis-compatible server with Lua support when local Redis isn't running
        self.client = fakeredis.aioredis.FakeRedis(decode_responses=True)
        self.backend_kind = "fakeredis"

    async def close(self) -> None:
        if self.client is not None:
            await self.client.aclose()
            self.client = None

    @staticmethod
    def lock_key(location_id: str, zone_id: str, slot_id: str) -> str:
        return f"parkview:lock:{location_id}:{zone_id}:{slot_id}"

    @staticmethod
    def availability_key(location_id: str) -> str:
        return f"parkview:availability:{location_id}"

    @staticmethod
    def zone_slots_key(location_id: str, zone_id: str) -> str:
        return f"parkview:slots:{location_id}:{zone_id}"

    async def _ensure_client(self) -> aioredis.Redis:
        if self.client is None:
            await self.connect()
        assert self.client is not None
        return self.client

    async def acquire_lock(
        self,
        *,
        location_id: str,
        zone_id: str,
        slot_id: str,
        holder_id: str,
        lock_type: str,
        ttl_seconds: int,
        lock_id: Optional[str] = None,
    ) -> tuple[bool, Dict[str, Any]]:
        r = await self._ensure_client()
        key = self.lock_key(location_id, zone_id, slot_id)
        now_ms = int(time.time() * 1000)
        expires_at_ms = now_ms + ttl_seconds * 1000
        rec = {
            "lockId": lock_id or f"LCK-{uuid.uuid4().hex[:8].upper()}",
            "locationId": location_id,
            "zoneId": zone_id,
            "slotId": slot_id,
            "holderId": holder_id,
            "lockType": lock_type,
            "acquiredAt": now_ms,
            "expiresAt": expires_at_ms,
            "ttlSeconds": ttl_seconds,
        }

        acquired = await r.set(key, json.dumps(rec), nx=True, ex=ttl_seconds)
        if acquired:
            return True, rec

        # Check if same holder already owns lock -> refresh TTL/upgrade lock_type
        raw_existing = await r.get(key)
        if raw_existing:
            existing = json.loads(raw_existing)
            if existing.get("holderId") == holder_id:
                rec["lockId"] = lock_id or existing["lockId"]
                await r.set(key, json.dumps(rec), ex=ttl_seconds)
                return True, rec
            return False, existing

        # Raced right as key expired; retry once
        acquired_retry = await r.set(key, json.dumps(rec), nx=True, ex=ttl_seconds)
        if acquired_retry:
            return True, rec
        raw_existing = await r.get(key)
        return False, json.loads(raw_existing) if raw_existing else rec

    async def get_lock(
        self, location_id: str, zone_id: str, slot_id: str
    ) -> Optional[Dict[str, Any]]:
        r = await self._ensure_client()
        raw = await r.get(self.lock_key(location_id, zone_id, slot_id))
        return json.loads(raw) if raw else None

    async def release_lock(
        self,
        location_id: str,
        zone_id: str,
        slot_id: str,
        holder_id: str,
        lock_id: str = "",
    ) -> int:
        r = await self._ensure_client()
        key = self.lock_key(location_id, zone_id, slot_id)
        try:
            res = await r.eval(_RELEASE_LOCK_LUA, 1, key, holder_id, lock_id)
            return int(res)
        except Exception:
            raw = await r.get(key)
            if not raw:
                return 0
            data = json.loads(raw)
            if data.get("holderId") == holder_id and (
                not lock_id or data.get("lockId") == lock_id
            ):
                return int(await r.delete(key))
            return -1

    async def force_clear_lock(self, location_id: str, zone_id: str, slot_id: str) -> None:
        r = await self._ensure_client()
        await r.delete(self.lock_key(location_id, zone_id, slot_id))

    async def list_active_locks(self) -> List[Dict[str, Any]]:
        r = await self._ensure_client()
        locks: List[Dict[str, Any]] = []
        now_ms = int(time.time() * 1000)
        async for key in r.scan_iter(match="parkview:lock:*"):
            raw = await r.get(key)
            if not raw:
                continue
            rec = json.loads(raw)
            if rec.get("expiresAt", 0) > now_ms:
                locks.append(rec)
        return locks

    async def sync_location_availability(self, loc: Dict[str, Any]) -> None:
        r = await self._ensure_client()
        avail_key = self.availability_key(loc["id"])
        await r.hset(
            avail_key,
            mapping={
                "locationId": loc["id"],
                "name": loc["name"],
                "category": loc["category"],
                "visibleTo": loc["visibleTo"],
                "totalSpots": str(loc["totalSpots"]),
                "availableSpots": str(loc["availableSpots"]),
                "pricePerHour": str(loc["pricePerHour"]),
                "peakMultiplier": str(loc.get("peakMultiplier", 1.0)),
                "updatedAt": str(int(time.time() * 1000)),
            },
        )
        for z in loc.get("zones", []):
            zkey = self.zone_slots_key(loc["id"], z["id"])
            if z.get("slots"):
                await r.hset(
                    zkey,
                    mapping={s["id"]: s["status"] for s in z["slots"]},
                )

    async def update_slot_status_cache(
        self, location_id: str, zone_id: str, slot_id: str, status: str, available_delta: int = 0
    ) -> None:
        r = await self._ensure_client()
        await r.hset(self.zone_slots_key(location_id, zone_id), slot_id, status)
        avail_key = self.availability_key(location_id)
        if available_delta != 0 and await r.exists(avail_key):
            await r.hincrby(avail_key, "availableSpots", available_delta)
        await r.hset(avail_key, "updatedAt", str(int(time.time() * 1000)))

    async def get_live_availability(
        self, location_id: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        r = await self._ensure_client()
        if location_id:
            data = await r.hgetall(self.availability_key(location_id))
            return [self._format_avail(data)] if data else []

        results: List[Dict[str, Any]] = []
        async for key in r.scan_iter(match="parkview:availability:*"):
            data = await r.hgetall(key)
            if data:
                results.append(self._format_avail(data))
        return results

    @staticmethod
    def _format_avail(data: Dict[str, str]) -> Dict[str, Any]:
        return {
            "locationId": data.get("locationId"),
            "name": data.get("name"),
            "category": data.get("category"),
            "visibleTo": data.get("visibleTo"),
            "totalSpots": int(data.get("totalSpots", 0)),
            "availableSpots": max(0, int(data.get("availableSpots", 0))),
            "pricePerHour": int(data.get("pricePerHour", 0)),
            "peakMultiplier": float(data.get("peakMultiplier", 1.0)),
            "updatedAt": int(data.get("updatedAt", 0)),
        }

    async def publish_event(self, event_type: str, data: Dict[str, Any]) -> None:
        r = await self._ensure_client()
        await r.publish(
            self.EVENTS_CHANNEL,
            json.dumps({"event": event_type, "data": data}),
        )


redis_layer = RedisLiveLayer()
