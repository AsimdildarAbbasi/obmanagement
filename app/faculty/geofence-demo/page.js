'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import 'leaflet/dist/leaflet.css';
import { API } from '../../lib/api';
import { getStoredUser } from '../../lib/auth';

const MapContainer = dynamic(() => import('react-leaflet').then((m) => m.MapContainer), { ssr: false });
const TileLayer = dynamic(() => import('react-leaflet').then((m) => m.TileLayer), { ssr: false });
const Circle = dynamic(() => import('react-leaflet').then((m) => m.Circle), { ssr: false });
const CircleMarker = dynamic(() => import('react-leaflet').then((m) => m.CircleMarker), { ssr: false });
const MapClickHandler = dynamic(() => import('./MapClickHandler'), { ssr: false });

const GREEN = '#0C7347';

function haversineMeters(lat1, lon1, lat2, lon2) {
  const earthRadiusMeters = 6371000;
  const toRad = (value) => (value * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function GeofenceDemoPage() {
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [geofences, setGeofences] = useState([]);
  const [officeBoys, setOfficeBoys] = useState([]);
  const [geofenceId, setGeofenceId] = useState('');
  const [officeBoyId, setOfficeBoyId] = useState('');
  const [description, setDescription] = useState('Bring a file from the office');
  const [triggerType, setTriggerType] = useState('Enter');
  const [point, setPoint] = useState(null);
  const [taskId, setTaskId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [triggering, setTriggering] = useState(false);
  const [pingResult, setPingResult] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async (facultyId) => {
    try {
      const [geoRes, obRes] = await Promise.all([
        fetch(`${API}/api/geofencetasks/geofences`),
        fetch(`${API}/api/tasks/byfaculty/${facultyId}`),
      ]);

      const geoJson = await geoRes.json().catch(() => []);
      const obJson = await obRes.json().catch(() => []);
      const geoList = Array.isArray(geoJson) ? geoJson : [];
      const obList = Array.isArray(obJson) ? obJson : [];

      setGeofences(geoList);
      setOfficeBoys(obList);
      if (geoList.length > 0) setGeofenceId(String(geoList[0].id));
      if (obList.length > 0) setOfficeBoyId(String(obList[0].id));
    } catch {
      setError('Could not load demo data. Make sure the API is running.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    // Tells FacultyLocationTracker to skip real GPS pings while this page is open.
    sessionStorage.setItem('demoMode', '1');

    const stored = getStoredUser();
    if (!stored || Number(stored.role) !== 2) {
      sessionStorage.removeItem('demoMode');
      router.push('/');
      return undefined;
    }

    setUser(stored);
    fetchData(stored.id);

    return () => {
      sessionStorage.removeItem('demoMode');
    };
  }, [router, fetchData]);

  const selectedGeofence = geofences.find((g) => String(g.id) === String(geofenceId)) || null;
  const selectedOfficeBoy = officeBoys.find((ob) => String(ob.id) === String(officeBoyId)) || null;

  const radius = selectedGeofence ? Number(selectedGeofence.radiusMeters) || 0 : 0;
  const mapCenter = selectedGeofence
    ? [Number(selectedGeofence.centerLatitude), Number(selectedGeofence.centerLongitude)]
    : [33.6413181694441, 73.0772185973312];

  const distance = useMemo(() => {
    if (!point || !selectedGeofence) return null;
    return haversineMeters(
      Number(selectedGeofence.centerLatitude),
      Number(selectedGeofence.centerLongitude),
      point.lat,
      point.lng
    );
  }, [point, selectedGeofence]);

  const isInside = distance !== null && distance <= radius;
  const matchesTrigger =
    distance !== null && (triggerType === 'Enter' ? isInside : !isInside);

  function pickPoint(latlng) {
    setPoint({ lat: latlng.lat, lng: latlng.lng });
    setPingResult(null);
    setSuccess('');
  }

  function chooseSamplePoint(kind) {
    if (!selectedGeofence) return;
    const offsetMeters = kind === 'inside' ? radius * 0.4 : radius + 150;
    setPoint({
      lat: Number(selectedGeofence.centerLatitude) + offsetMeters / 111320,
      lng: Number(selectedGeofence.centerLongitude),
    });
    setPingResult(null);
    setSuccess('');
  }

  async function createDemoTask() {
    setError('');
    setSuccess('');

    if (!user) return;
    if (!selectedGeofence) return setError('Select a geofence');
    if (!officeBoyId) return setError('Select an office boy');
    if (!description.trim()) return setError('Enter a task description');

    setCreating(true);
    try {
      const res = await fetch(`${API}/api/geofencetasks/createGeofenceTask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          facultyAccountId: user.id,
          officeBoyAccountId: parseInt(officeBoyId, 10),
          geofenceId: parseInt(geofenceId, 10),
          triggerType,
          description: description.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message || 'Could not create demo task');
        return;
      }

      setTaskId(data.taskId);
      setPingResult(null);
      setSuccess(
        `Demo task ${data.taskId} created for ${
          selectedOfficeBoy?.name || 'the office boy'
        }. Now choose a point and simulate it.`
      );
    } catch {
      setError('Server error while creating the demo task');
    } finally {
      setCreating(false);
    }
  }

  async function simulatePoint() {
    setError('');
    setSuccess('');

    if (!user) return;
    if (!point) return setError('Choose a point on the map first');
    if (!taskId) return setError('Create the demo task first');

    setTriggering(true);
    try {
      const res = await fetch(`${API}/api/facultytracking/ping`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          facultyAccountId: user.id,
          latitude: point.lat,
          longitude: point.lng,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message || 'Could not simulate the location');
        return;
      }

      setPingResult(data);
      if (data.taskTriggered) {
        setSuccess('Match found. The task is now visible to the office boy.');
        setTaskId(null);
      } else {
        setSuccess('No matching pending task for this condition. Try the other trigger or create a new demo task.');
      }
    } catch {
      setError('Server error while simulating the location');
    } finally {
      setTriggering(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-8 h-8 border-4 border-[#0C7347] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-full bg-gradient-to-b from-[#F3FAF5] to-[#F8FAFB] p-6 lg:p-10">
      <div className="mb-6 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-extrabold text-gray-800">Geofence Demo</h1>
          <p className="text-gray-500 mt-1">
            Simulate a faculty location on the map and watch the office-boy task trigger.
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.push('/faculty/dashboard')}
          className="px-4 py-2 rounded-xl text-sm font-semibold border border-gray-200 text-gray-600 hover:bg-white"
        >
          Back to dashboard
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-6 items-start max-w-7xl">
        {/* Map */}
        <section className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="text-lg font-bold text-gray-800">Demo map</h2>
            <p className="text-xs text-gray-400 mt-1">
              Click anywhere to place the simulated faculty point.
            </p>
          </div>

          <div className="h-[420px] w-full relative z-0">
            {selectedGeofence ? (
              <MapContainer
                key={selectedGeofence.id}
                center={mapCenter}
                zoom={17}
                scrollWheelZoom
                className="h-full w-full z-0"
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <Circle
                  center={mapCenter}
                  radius={radius}
                  pathOptions={{ color: GREEN, fillColor: GREEN, fillOpacity: 0.18, weight: 2 }}
                />
                <CircleMarker
                  center={mapCenter}
                  radius={6}
                  pathOptions={{ color: GREEN, fillColor: GREEN, fillOpacity: 1 }}
                />
                {point && (
                  <CircleMarker
                    center={[point.lat, point.lng]}
                    radius={9}
                    pathOptions={{ color: '#EF4444', fillColor: '#EF4444', fillOpacity: 1 }}
                  />
                )}
                <MapClickHandler onPick={pickPoint} />
              </MapContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-gray-400">
                No active geofence found. Add one in the Geofence table first.
              </div>
            )}
          </div>

          <div className="px-6 py-3 bg-gray-50 border-t border-gray-100 flex flex-wrap gap-x-6 gap-y-1 text-xs text-gray-500">
            <span className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full" style={{ backgroundColor: GREEN }} />
              Saved geofence radius: {radius} m
            </span>
            <span className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-red-500" />
              Simulated point
            </span>
          </div>
        </section>

        {/* Controls */}
        <aside className="space-y-5">
          <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <h2 className="text-lg font-bold text-gray-800 mb-4">1. Create demo task</h2>

            <label className="block text-sm font-semibold text-gray-700">
              Office boy
              <select
                value={officeBoyId}
                onChange={(e) => setOfficeBoyId(e.target.value)}
                className="mt-2 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 outline-none focus:border-[#0C7347]"
              >
                <option value="">Select office boy</option>
                {officeBoys.map((ob) => (
                  <option key={ob.id} value={ob.id}>{ob.name}</option>
                ))}
              </select>
            </label>

            <label className="block text-sm font-semibold text-gray-700 mt-4">
              Geofence
              <select
                value={geofenceId}
                onChange={(e) => setGeofenceId(e.target.value)}
                className="mt-2 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 outline-none focus:border-[#0C7347]"
              >
                <option value="">Select geofence</option>
                {geofences.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </label>

            <label className="block text-sm font-semibold text-gray-700 mt-4">
              Description
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={255}
                className="mt-2 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 outline-none focus:border-[#0C7347]"
              />
            </label>

            <div className="mt-5">
              <p className="text-sm font-semibold text-gray-700 mb-2">Trigger condition</p>
              <div className="inline-flex w-full p-1 rounded-xl bg-gray-100">
                {[
                  { value: 'Enter', label: 'Inside' },
                  { value: 'Exit', label: 'Outside' },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setTriggerType(option.value)}
                    className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${
                      triggerType === option.value
                        ? 'bg-white text-[#0C7347] shadow-sm'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-400 mt-2">
                Inside sends Enter. Outside sends Exit.
              </p>
            </div>

            <button
              type="button"
              onClick={createDemoTask}
              disabled={creating}
              className="mt-5 w-full py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-60"
              style={{ backgroundColor: GREEN }}
            >
              {creating ? 'Creating...' : 'Create demo task'}
            </button>

            {taskId && (
              <p className="mt-3 text-xs font-semibold text-[#0C7347]">
                Pending demo task: {taskId}
              </p>
            )}
          </section>

          <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <h2 className="text-lg font-bold text-gray-800 mb-2">2. Simulate location</h2>
            <p className="text-xs text-gray-400 mb-4">
              Click the map or use a sample point, then send it to the trigger API.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => chooseSamplePoint('inside')}
                className="py-2 rounded-xl text-xs font-semibold border border-gray-200 text-gray-600 hover:bg-gray-50"
              >
                Use inside point
              </button>
              <button
                type="button"
                onClick={() => chooseSamplePoint('outside')}
                className="py-2 rounded-xl text-xs font-semibold border border-gray-200 text-gray-600 hover:bg-gray-50"
              >
                Use outside point
              </button>
            </div>

            {point && (
              <div className="mt-4 rounded-xl bg-gray-50 p-3 text-xs text-gray-500">
                <p>Selected: {point.lat.toFixed(6)}, {point.lng.toFixed(6)}</p>
                {distance !== null && (
                  <div className="mt-2 space-y-1">
                    <p>Distance from center: {Math.round(distance)} m</p>
                    <p className="font-semibold" style={{ color: isInside ? GREEN : '#EF4444' }}>
                      {isInside ? 'Inside geofence' : 'Outside geofence'}
                    </p>
                    <p>
                      Matches selected trigger:{' '}
                      <span className={matchesTrigger ? 'text-[#0C7347] font-semibold' : 'text-gray-500'}>
                        {matchesTrigger ? 'Yes' : 'No'}
                      </span>
                    </p>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={simulatePoint}
              disabled={triggering || !point || !taskId}
              className="mt-5 w-full py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-60"
              style={{ backgroundColor: GREEN }}
            >
              {triggering ? 'Checking...' : 'Check and trigger task'}
            </button>

            {pingResult && (
              <p className="mt-3 text-xs text-gray-500">
                Backend result:{' '}
                <span className={pingResult.taskTriggered ? 'text-[#0C7347] font-bold' : ''}>
                  {pingResult.taskTriggered ? 'task triggered' : 'no task triggered'}
                </span>
              </p>
            )}
          </section>

          {error && (
            <div className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
              {error}
            </div>
          )}

          {success && (
            <div className="rounded-2xl border border-green-100 bg-green-50 px-4 py-3 text-sm text-[#0C7347]">
              {success}
            </div>
          )}

          <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <h3 className="text-sm font-bold text-gray-800">Presentation steps</h3>
            <ol className="mt-3 space-y-2 text-xs text-gray-500 list-decimal pl-5">
              <li>Create a task with the Inside trigger.</li>
              <li>Use the inside point and press Check and trigger task.</li>
              <li>Create another task with the Outside trigger.</li>
              <li>Use the outside point and press Check and trigger task.</li>
              <li>Open the office boy account to show both tasks.</li>
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
