'use client';
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import 'leaflet/dist/leaflet.css';
import { API } from '../../lib/api';

const MapContainer = dynamic(() => import('react-leaflet').then((m) => m.MapContainer), { ssr: false });
const TileLayer = dynamic(() => import('react-leaflet').then((m) => m.TileLayer), { ssr: false });
const Marker = dynamic(() => import('react-leaflet').then((m) => m.Marker), { ssr: false });
const Popup = dynamic(() => import('react-leaflet').then((m) => m.Popup), { ssr: false });
const Circle = dynamic(() => import('react-leaflet').then((m) => m.Circle), { ssr: false });
const MapClickHandler = dynamic(() => import('./MapClickHandler'), { ssr: false });

export default function AddTripTaskModal({ notification, facultyId, onClose, onAdded }) {
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState(null); // {lat,lng} or null = original location

  const originLat = notification.latitude != null ? Number(notification.latitude) : null;
  const originLng = notification.longitude != null ? Number(notification.longitude) : null;
  const hasOrigin = originLat != null && originLng != null && !isNaN(originLat) && !isNaN(originLng);
  const center = hasOrigin ? [originLat, originLng] : [33.6413181694441, 73.0772185973312];
  const radiusMeters = 100; // must match backend Trip:NearbyRadiusMeters

  function distanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = (v) => (v * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function onPick(latlng) {
    setError('');
    if (hasOrigin) {
      const d = distanceMeters(originLat, originLng, latlng.lat, latlng.lng);
      if (d > radiusMeters) {
        setPicked(null);
        setError(`Selected point is ${Math.round(d)}m away. Please pick within ${radiusMeters}m of original location.`);
        return;
      }
    }
    setPicked({ lat: latlng.lat, lng: latlng.lng });
  }

  async function submit() {
    if (!description.trim()) {
      setError('Description is required');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const body = {
        facultyAccountId: facultyId,
        description: description.trim(),
      };
      // If faculty picked a point, send lat/lng. Otherwise keep original location.
      if (picked) {
        body.latitude = picked.lat;
        body.longitude = picked.lng;
      } else if (notification.locationId) {
        body.locationId = notification.locationId;
      }

      const res = await fetch(`${API}/api/tasks/${notification.taskId}/add-to-trip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const text = await res.text();
      const json = text ? JSON.parse(text) : {};
      if (!res.ok) {
        setError(json.message || 'Could not add task');
        return;
      }
      onAdded(json.message || 'Task added to trip');
    } catch {
      setError('Could not add task');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-xl border border-gray-100 p-6 max-h-[90vh] overflow-y-auto">
        <h3 className="text-lg font-bold text-gray-800">Add task to this trip</h3>
        <p className="text-sm text-gray-500 mt-1">
          {notification.officeBoyName} is going to {notification.locationName}.
          Pick the same place or a point within {radiusMeters}m on the map.
        </p>

        <div className="mt-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">My task</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={255}
              placeholder="Describe what you need..."
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0C7347]/20 focus:border-[#0C7347]"
            />
            <p className="text-[11px] text-gray-400 mt-1">{description.length}/255</p>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-sm font-medium text-gray-700">Task location (map)</label>
              <button type="button" onClick={() => { setPicked(null); setError(''); }} className="text-xs text-[#0C7347] font-semibold hover:underline">
                Use original location
              </button>
            </div>

            <div className="h-64 rounded-xl overflow-hidden border border-gray-200 bg-gray-50">
              {hasOrigin ? (
                <MapContainer center={center} zoom={17} className="h-full w-full">
                  <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                  <Circle center={center} radius={radiusMeters} pathOptions={{ color: '#0C7347', fillColor: '#0C7347', fillOpacity: 0.08, weight: 2 }} />
                  <Marker position={center}>
                    <Popup>Original trip location</Popup>
                  </Marker>
                  <MapClickHandler onPick={onPick} />
                  {picked && (
                    <Marker position={[picked.lat, picked.lng]}>
                      <Popup>Selected task location</Popup>
                    </Marker>
                  )}
                </MapContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-gray-500 px-4 text-center">
                  Original location has no coordinates. The task will use the original saved location.
                </div>
              )}
            </div>

            <p className="text-[11px] text-gray-500 mt-2">
              {picked
                ? `Selected point: ${picked.lat.toFixed(5)}, ${picked.lng.toFixed(5)} (within ${radiusMeters}m)`
                : `Using original location: ${notification.locationName || 'Trip location'}. Click map to pick a nearby point (max ${radiusMeters}m).`}
            </p>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-sm font-semibold border border-gray-200 text-gray-600 hover:bg-gray-50">
            Cancel
          </button>
          <button type="button" onClick={submit} disabled={saving}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-[#0C7347] hover:bg-[#095c39] disabled:opacity-60">
            {saving ? 'Adding...' : 'Add task'}
          </button>
        </div>
      </div>
    </div>
  );
}
