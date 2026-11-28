import React from 'react';
import { X } from 'lucide-react';
import { ParkingLocation } from '../../types/parking';
import { LatLng } from '../../lib/geo';
import { GoogleParkingMap } from './GoogleParkingMap';

interface InAppRouteModalProps {
  open: boolean;
  onClose: () => void;
  location: ParkingLocation;
  userLocation: LatLng;
  locationSource: 'gps' | 'default';
  onRequestGps: () => void;
}

/**
 * In-app interactive Google Maps route modal (replaces external Google Maps redirects).
 */
export const InAppRouteModal: React.FC<InAppRouteModalProps> = ({
  open,
  onClose,
  location,
  userLocation,
  locationSource,
  onRequestGps,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Route to ${location.name}`}
    >
      <div className="w-full max-w-3xl overflow-hidden rounded-3xl bg-[#F6F5F1] p-4 shadow-2xl sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <p className="font-mono-tabular text-[11px] font-bold uppercase tracking-wider text-[#0D9488]">
              In-App Google Maps Navigation
            </p>
            <h2 className="font-display text-lg font-extrabold text-[#111318]">
              Route to {location.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-white p-2 text-[#4B5262] shadow-xs hover:text-[#111318]"
            aria-label="Close map"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <GoogleParkingMap
          locations={[location]}
          userLocation={userLocation}
          locationSource={locationSource}
          selectedLocationId={location.id}
          nearestLocationId={location.id}
          onSelectLocation={() => {}}
          onRequestGps={onRequestGps}
          heightClass="h-[420px]"
        />
      </div>
    </div>
  );
};
