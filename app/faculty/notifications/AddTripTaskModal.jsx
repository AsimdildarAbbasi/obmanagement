'use client';
import { useEffect, useState } from 'react';
import { API } from '../../lib/api';

export default function AddTripTaskModal({ notification, facultyId, onClose, onAdded }) {
  const [description, setDescription] = useState('');
  const [locationId, setLocationId] = useState(
    notification.locationId ? String(notification.locationId) : ''
  );
  const [locations, setLocations] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function loadLocations() {
      try {
        const res = await fetch(`${API}/api/tasks/Locations`);
        const text = await res.text();
        const json = text ? JSON.parse(text) : [];
        if (!cancelled && Array.isArray(json)) setLocations(json);
      } catch {
        // Location list is optional - the trip location is preselected anyway.
      }
    }
    loadLocations();
    return () => { cancelled = true; };
  }, []);

  async function submit() {
    if (!description.trim()) {
      setError('Please describe what you need.');
      return;
    }
    if (description.trim().length > 255) {
      setError('Description cannot exceed 255 characters.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const payload = {
        facultyAccountId: facultyId,
        description: description.trim(),
      };
      if (locationId) payload.locationId = parseInt(locationId, 10);

      const res = await fetch(`${API}/api/tasks/${notification.taskId}/add-to-trip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message || 'Could not add your task.');
        return;
      }
      onAdded?.(data);
      onClose();
    } catch {
      setError('Server error. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl shadow-xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-xl font-bold text-gray-800">Add my task</h2>
        <p className="text-sm text-gray-500 mt-1">
          {notification.officeBoyName || 'The office boy'} is going to{' '}
          <span className="font-semibold text-gray-700">
            {notification.locationName || 'an outside location'}
          </span>
          . Add what you need and it will be added to the same trip.
        </p>
        {notification.tripTaskCount > 1 && (
          <p className="text-xs text-[#0C7347] font-semibold mt-2">
            {notification.tripTaskCount} tasks already on this trip
          </p>
        )}

        <label className="block text-sm font-semibold text-gray-700 mt-5">
          What do you need?
          <textarea
            rows={4}
            maxLength={255}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. One chicken sandwich and a bottle of water"
            className="mt-2 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 outline-none focus:border-[#0C7347]"
          />
        </label>

        <label className="block text-sm font-semibold text-gray-700 mt-4">
          Location
          <select
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
            className="mt-2 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 outline-none focus:border-[#0C7347]"
          >
            <option value="">Use the trip location</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>
        </label>
        <p className="text-xs text-gray-400 mt-1">
          You can keep the trip location or choose a nearby one.
        </p>

        {error && <p className="text-sm text-red-500 mt-3">{error}</p>}

        <div className="flex justify-end gap-3 mt-6">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold border border-gray-200 text-gray-600 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={saving}
            className="px-5 py-2 rounded-xl text-sm font-semibold text-white disabled:opacity-60"
            style={{ backgroundColor: '#0C7347' }}
          >
            {saving ? 'Adding...' : 'Add task'}
          </button>
        </div>
      </div>
    </div>
  );
}
