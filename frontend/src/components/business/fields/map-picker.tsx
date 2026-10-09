"use client";

import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { LocateFixedIcon } from "lucide-react";
import { useEffect } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

// CSS pin (avoids Leaflet's default marker images, which bundlers can't resolve).
const pin = L.divIcon({
  className: "",
  html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:var(--primary);border:3px solid white;box-shadow:0 4px 12px rgb(0 0 0 / .3)"></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});

type LatLng = { lat: number; lng: number };

function ClickToPlace({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function Recenter({ center, zoom }: { center: LatLng; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom);
  }, [center.lat, center.lng, zoom, map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function MapPicker({
  value,
  fallbackCenter,
  onChange,
}: {
  value: LatLng | null;
  fallbackCenter: LatLng;
  onChange: (p: LatLng) => void;
}) {
  const center = value ?? fallbackCenter;

  const locate = () => {
    if (!navigator.geolocation)
      return void toast.error("مرورگر شما موقعیت‌یابی را پشتیبانی نمی‌کند.");
    navigator.geolocation.getCurrentPosition(
      (pos) => onChange({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => toast.error("دسترسی به موقعیت شما ممکن نشد."),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-border">
      <MapContainer
        center={center}
        zoom={value ? 16 : 13}
        className="z-0 h-72 w-full"
        scrollWheelZoom={false}
        attributionControl
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Recenter center={center} zoom={value ? 16 : 13} />
        <ClickToPlace onPick={onChange} />
        {value && (
          <Marker
            position={value}
            icon={pin}
            draggable
            eventHandlers={{
              dragend: (e) => {
                const ll = (e.target as L.Marker).getLatLng();
                onChange({ lat: ll.lat, lng: ll.lng });
              },
            }}
          />
        )}
      </MapContainer>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={locate}
        className="absolute start-3 top-3 z-[400] bg-background/95 shadow-soft"
      >
        <LocateFixedIcon /> موقعیت فعلی من
      </Button>
    </div>
  );
}
