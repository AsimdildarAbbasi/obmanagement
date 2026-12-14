'use client';

import { useMapEvents } from 'react-leaflet';

export default function MapClickHandler({ onPick }) {
  useMapEvents({
    click(event) {
      onPick(event.latlng);
    },
  });

  return null;
}
