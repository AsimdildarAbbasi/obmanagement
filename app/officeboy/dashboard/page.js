'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import 'leaflet/dist/leaflet.css';
import { API } from '../../lib/api';
import UserAvatar from '../../components/UserAvatar';

const MapContainer = dynamic(() => import('react-leaflet').then((m) => m.MapContainer), { ssr: false });
const TileLayer = dynamic(() => import('react-leaflet').then((m) => m.TileLayer), { ssr: false });
const Circle = dynamic(() => import('react-leaflet').then((m) => m.Circle), { ssr: false });
const CircleMarker = dynamic(() => import('react-leaflet').then((m) => m.CircleMarker), { ssr: false });
const Popup = dynamic(() => import('react-leaflet').then((m) => m.Popup), { ssr: false });
const MapClickHandler = dynamic(() => import('../available-tasks/MapClickHandler'), { ssr: false });

const BRAND = '#0C7347';

/* ---------- helpers ---------- */

function formatDate(d) {
  if (!d) return '';
  return new Date(d).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

// "Due in 2h 10m" / "Overdue by 35m" â€” returns { text, tone }
function dueInfo(taskTime) {
  if (!taskTime) return null;
  const diffMin = Math.round((new Date(taskTime).getTime() - Date.now()) / 60000);
  if (isNaN(diffMin)) return null;
  const abs = Math.abs(diffMin);
  const days = Math.floor(abs / 1440);
  const hours = Math.floor((abs % 1440) / 60);
  const mins = abs % 60;
  const span = days > 0 ? `${days}d ${hours}h` : hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  if (diffMin < 0) return { text: `Overdue by ${span}`, tone: 'red' };
  if (diffMin <= 60) return { text: `Due in ${span}`, tone: 'amber' };
  return { text: `Due in ${span}`, tone: 'green' };
}

const TONES = {
  red: 'bg-red-50 text-red-700 border-red-100',
  amber: 'bg-amber-50 text-amber-700 border-amber-100',
  green: 'bg-emerald-50 text-emerald-700 border-emerald-100',
};

const ICONS = {
  pin: 'M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z',
  clock: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  clip: 'M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13',
  note: 'M7 8h10M7 12h6m-6 4h10M5 4h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z',
  play: 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z',
  check: 'M5 13l4 4L19 7',
};

const Icon = ({ d, size = 16, color = '#6B7280' }) => (
  <svg width={size} height={size} fill="none" stroke={color} strokeWidth="2" viewBox="0 0 24 24" className="shrink-0">
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);

/* ---------- components ---------- */

function StatCard({ icon, label, count, color }) {
  return (
    <div className="bg-white rounded-2xl p-5 flex items-center gap-4 shadow-sm border border-gray-100 flex-1">
      <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ backgroundColor: color + '18', color }}>
        {icon}
      </div>
      <div>
        <p className="text-sm text-gray-500">{label}</p>
        <p className="text-2xl font-bold text-gray-800">{count ?? 0}</p>
      </div>
    </div>
  );
}

function DashboardTaskCard({ task, onStart, onComplete, onReportOutside, geofence }) {
  const [busy, setBusy] = useState(false);
  const [showOutsideDemo, setShowOutsideDemo] = useState(false);
  const [pickedPoint, setPickedPoint] = useState(null);
  const [reportMsg, setReportMsg] = useState('');
  const inProgress = task.status === 'In Progress';
  const pending = task.status === 'Pending';
  const due = dueInfo(task.taskTime);

  async function run(fn) {
    setBusy(true);
    await fn(task.taskId);
    setBusy(false);
  }

  async function reportOutside() {
    if (!pickedPoint) { setReportMsg('Click on the map outside the building first.'); return; }
    setBusy(true);
    setReportMsg('');
    const msg = await onReportOutside(task.taskId, pickedPoint);
    setReportMsg(msg || '');
    setBusy(false);
  }

  return (
    <article className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex h-full">
      {/* status stripe */}
      <div className="w-1.5 shrink-0" style={{ backgroundColor: inProgress ? BRAND : '#F59E0B' }} />

      <div className="flex-1 min-w-0 p-4 flex flex-col">
        {/* Faculty + chips */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <UserAvatar name={task.assignedBy} imageUrl={task.assignedByImageUrl} size={36} />
            <div className="min-w-0">
              <p className="text-[11px] text-gray-400 leading-tight">Assigned by</p>
              <p className="text-sm font-semibold text-gray-800 truncate">
                {task.assignedBy || 'Faculty member'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-1.5">
            <span
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                inProgress ? 'bg-[#0C7347]/10 text-[#0C7347]' : 'bg-amber-100 text-amber-700'
              }`}
            >
              {inProgress ? 'In progress' : pending ? 'Pending' : task.status}
            </span>
            {task.isOutsideCampus && (
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-orange-100 text-orange-700">
                Outside campus
              </span>
            )}
            {task.tripTaskCount > 1 && (
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-blue-100 text-blue-700">
                Trip: {task.tripTaskCount} tasks
              </span>
            )}
          </div>
        </div>

        {/* Description */}
        <h4 className="text-[15px] font-semibold text-gray-900 leading-snug break-words">
          {task.description || 'Untitled task'}
        </h4>

        {/* Remarks */}
        {task.remarks && (
          <div className="mt-2.5 flex gap-2 rounded-lg bg-gray-50 border border-gray-100 px-3 py-2">
            <Icon d={ICONS.note} size={14} color="#9CA3AF" />
            <p className="text-xs text-gray-600 leading-relaxed break-words line-clamp-3">{task.remarks}</p>
          </div>
        )}

        {/* Details */}
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex items-start gap-2 text-sm text-gray-700">
            <Icon d={ICONS.pin} size={15} color={BRAND} />
            <span className="break-words">{task.location || 'No location'}</span>
          </div>
          <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-sm text-gray-700">
            <Icon d={ICONS.clock} size={15} color={BRAND} />
            <span>{formatDate(task.taskTime) || 'No time set'}</span>
            {due && (
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${TONES[due.tone]}`}>
                {due.text}
              </span>
            )}
          </div>
          {task.attachments.length > 0 && (
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <Icon d={ICONS.clip} size={14} color="#9CA3AF" />
              {task.attachments.length} attachment{task.attachments.length > 1 ? 's' : ''}
            </div>
          )}
        </div>

        {/* Manual outside-building demo for outside Now/Later tasks */}
        {task.isOutsideCampus && (
          <div className="mt-4 rounded-xl border border-orange-200 bg-orange-50/60 p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-orange-800">Outside trip (manual demo)</p>
                <p className="text-[11px] text-orange-700 mt-0.5">Click outside the university building on map, then notify faculty.</p>
              </div>
              <button type="button" onClick={() => { setShowOutsideDemo((v) => !v); setReportMsg(''); }} className="text-xs font-semibold text-orange-800 underline">
                {showOutsideDemo ? 'Hide map' : 'Open map'}
              </button>
            </div>

            {showOutsideDemo && (
              <div className="mt-3">
                <div className="h-52 rounded-lg overflow-hidden border border-orange-200 bg-white">
                  {geofence ? (
                    <MapContainer center={[Number(geofence.centerLatitude), Number(geofence.centerLongitude)]} zoom={17} className="h-full w-full">
                      <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                      <Circle center={[Number(geofence.centerLatitude), Number(geofence.centerLongitude)]} radius={Number(geofence.radiusMeters) || 60}
                        pathOptions={{ color: '#0C7347', fillColor: '#0C7347', fillOpacity: 0.08, weight: 2 }} />
                      <MapClickHandler onPick={(latlng) => { setPickedPoint({ lat: latlng.lat, lng: latlng.lng }); setReportMsg(''); }} />
                      {pickedPoint && (
                        <CircleMarker center={[pickedPoint.lat, pickedPoint.lng]} radius={8} pathOptions={{ color: '#dc2626', fillColor: '#dc2626', fillOpacity: 0.9 }}>
                          <Popup>Selected point</Popup>
                        </CircleMarker>
                      )}
                    </MapContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-gray-500">Building geofence not loaded.</div>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button type="button" disabled={busy} onClick={reportOutside}
                    className="px-3 py-2 rounded-lg text-xs font-semibold text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-50">
                    {busy ? 'Sending...' : 'I am outside building (notify faculty)'}
                  </button>
                  <span className="text-[11px] text-gray-600">
                    {pickedPoint ? `Selected: ${pickedPoint.lat.toFixed(5)}, ${pickedPoint.lng.toFixed(5)}` : 'Click on the map to select a point.'}
                  </span>
                </div>
                {reportMsg && <p className="mt-2 text-xs text-gray-700">{reportMsg}</p>}
              </div>
            )}
          </div>
        )}

        {/* Action */}
        {(pending || inProgress) && (
          <div className="mt-auto pt-4">
            <button
              onClick={() => run(inProgress ? onComplete : onStart)}
              disabled={busy}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-white text-sm font-semibold disabled:opacity-60 hover:opacity-95 transition-opacity"
              style={{ backgroundColor: BRAND }}
            >
              <Icon d={inProgress ? ICONS.check : ICONS.play} size={10} color="#fff" />
              {busy ? 'Please wait...' : inProgress ? 'Mark complete' : 'Start task'}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

/* ---------- page ---------- */

export default function OfficeBoyDashboard() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [geofence, setGeofence] = useState(null);

  useEffect(() => {
    const stored = sessionStorage.getItem('user');
    if (!stored) { router.push('/'); return; }
    const parsed = JSON.parse(stored);
    if (parsed.role !== 1) { router.push('/'); return; }
    setUser(parsed);
    fetchTasks(parsed.id);
    fetchGeofence();
  }, []);

  async function startTask(taskId) {
    try {
      await fetch(`${API}/api/tasks/${taskId}/start`, { method: 'PUT' });
      await fetchTasks(user.id);
    } catch (e) { console.error(e); }
  }

  async function completeTask(taskId) {
    try {
      await fetch(`${API}/api/tasks/${taskId}/complete`, { method: 'PUT' });
      await fetchTasks(user.id);
    } catch (e) { console.error(e); }
  }

  async function fetchGeofence() {
    try {
      const res = await fetch(`${API}/api/geofencetasks/geofences`);
      const json = await res.json().catch(() => []);
      const list = Array.isArray(json) ? json : [];
      const biit = list.find((g) => String(g.name || '').toLowerCase().includes('biit')) || list[0] || null;
      setGeofence(biit);
    } catch (e) { console.error(e); }
  }

  async function handleReportOutside(taskId, point) {
    try {
      const res = await fetch(`${API}/api/tasks/${taskId}/report-outside-building`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ officeBoyAccountId: user.id, latitude: point.lat, longitude: point.lng }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return json.message || 'Could not send notification.';
      return json.message || (json.notified ? 'Faculty notified.' : 'Not outside building.');
    } catch (e) {
      console.error(e);
      return 'Could not send notification.';
    }
  }

  async function fetchTasks(id) {
    try {
      const res = await fetch(`${API}/api/officeboy/${id}/tasks`);
      const text = await res.text();

      if (!res.ok) {
        console.error(`Failed to fetch office-boy tasks (HTTP ${res.status}):`, text);
        setTasks([]);
        return;
      }

      let json;
      try {
        json = text ? JSON.parse(text) : [];
      } catch {
        console.error('The office-boy tasks endpoint returned invalid JSON:', text);
        setTasks([]);
        return;
      }

      const normalized = (Array.isArray(json) ? json : []).map(t => ({
        ...t,
        taskId: t.taskId ?? t.TaskId ?? t.id ?? t.Id,
        description: t.description ?? t.Description ?? '',
        status: t.status ?? t.Status ?? '',
        location: t.location ?? t.Location ?? '',
        latitude: t.latitude ?? t.Latitude,
        longitude: t.longitude ?? t.Longitude,
        assignedBy: t.assignedBy ?? t.AssignedBy ?? '',
        assignedByImageUrl: t.assignedByImageUrl ?? t.AssignedByImageUrl ?? null,
        taskTime: t.taskTime ?? t.TaskTime,
        rating: t.rating ?? t.Rating,
        remarks: t.remarks ?? t.Remarks ?? '',
        isOutsideCampus: t.isOutsideCampus ?? t.IsOutsideCampus ?? false,
        attachments: Array.isArray(t.attachments) ? t.attachments : [],
        currentLocationId: t.currentLocationId ?? t.CurrentLocationId,
        currentLocationName: t.currentLocationName ?? t.CurrentLocationName,
        tripId: t.tripId ?? t.TripId ?? null,
        tripTaskCount: t.tripTaskCount ?? t.TripTaskCount ?? 0,
      }));
      setTasks(normalized);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  const pendingCount = tasks.filter(t => t.status === 'Pending').length;
  const inProgressCount = tasks.filter(t => t.status === 'In Progress').length;
  const completedCount = tasks.filter(t => t.status === 'Completed').length;

  // In-progress first, then by scheduled time
  const activeTasks = tasks
    .filter(t => t.status !== 'Completed')
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'In Progress' ? -1 : 1;
      return new Date(a.taskTime || 0) - new Date(b.taskTime || 0);
    });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-8 h-8 border-4 border-[#0C7347] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-8">

      {/* â”€â”€ Header â”€â”€ */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Dashboard</h1>
        <div className="relative">
          <div className="w-9 h-9 rounded-full bg-white border border-gray-200 flex items-center justify-center shadow-sm">
            <svg width="18" height="18" fill="none" stroke="#6B7280" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
          </div>
          {pendingCount > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#0C7347] rounded-full flex items-center justify-center">
              <span className="text-white text-xs font-bold">{pendingCount}</span>
            </span>
          )}
        </div>
      </div>

      {/* â”€â”€ Welcome + stats â”€â”€ */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 mb-6">
        <h2 className="text-xl font-bold text-gray-800">
          Welcome, {user?.name?.split(' ')[0]}
        </h2>
        <p className="text-sm text-gray-400 mt-1 mb-5">Your tasks for today</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            color="#0C7347" label="Pending" count={pendingCount}
            icon={<svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>}
          />
          <StatCard
            color="#0C7347" label="In Progress" count={inProgressCount}
            icon={<svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>}
          />
          <StatCard
            color="#0C7347" label="Completed" count={completedCount}
            icon={<svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>}
          />
          <StatCard
            color="#0C7347" label="Notifications" count={pendingCount}
            icon={<svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>}
          />
        </div>
      </div>

      {/* â”€â”€ Active Tasks â”€â”€ */}
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-base font-semibold text-gray-800">Active tasks</h3>
        {activeTasks.length > 0 && (
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#0C7347]/10 text-[#0C7347]">
            {activeTasks.length}
          </span>
        )}
      </div>

      {activeTasks.length === 0 ? (
        <div className="bg-white rounded-2xl py-12 px-6 text-center shadow-sm border border-gray-100">
          <p className="text-gray-700 text-sm font-semibold">No active tasks</p>
          <p className="text-gray-400 text-xs mt-1">New tasks from faculty will show up here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {activeTasks.map(task => (
            <DashboardTaskCard
              key={task.taskId}
              task={task}
              onStart={startTask}
              onComplete={completeTask}
              onReportOutside={handleReportOutside}
              geofence={geofence}
            />
          ))}
        </div>
      )}

    </div>
  );
}
