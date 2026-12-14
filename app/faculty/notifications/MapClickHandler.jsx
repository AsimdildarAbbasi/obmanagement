'use client';
import { useMapEvents } from 'react-leaflet';
export default function MapClickHandler({ onPick }) {
  useMapEvents({ click(e) { onPick(e.latlng); } });
  return null;
}
