'use client';

import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { auth } from './lib/firebase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { fetchRooms } from './lib/room';
import {
  fetchBookingsForRooms, createBooking, updateBooking,
  deleteBooking, joinBooking, leaveBooking,
} from './lib/bookings';
import { Room, Booking } from './lib/types';

const ROOM_COLORS = [
  { bg: 'bg-indigo-100', text: 'text-indigo-700', dot: 'bg-indigo-500', border: 'border-indigo-200' },
  { bg: 'bg-emerald-100', text: 'text-emerald-700', dot: 'bg-emerald-500', border: 'border-emerald-200' },
  { bg: 'bg-rose-100', text: 'text-rose-700', dot: 'bg-rose-500', border: 'border-rose-200' },
  { bg: 'bg-amber-100', text: 'text-amber-700', dot: 'bg-amber-500', border: 'border-amber-200' },
  { bg: 'bg-sky-100', text: 'text-sky-700', dot: 'bg-sky-500', border: 'border-sky-200' },
  { bg: 'bg-violet-100', text: 'text-violet-700', dot: 'bg-violet-500', border: 'border-violet-200' },
];

const DAY_START = 8;
const DAY_END = 20;
const HOUR_HEIGHT = 64; 

function colorFor(roomId: string, rooms: Room[]) {
  const idx = rooms.findIndex(r => r.id === roomId);
  return ROOM_COLORS[idx % ROOM_COLORS.length] || ROOM_COLORS[0];
}

function startOfWeek(date: Date) {
  const d = new Date(date);
  const day = (d.getDay() + 6) % 7; 
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}

const WEEKDAYS = ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'НД'];

export default function CalendarPage() {
  const [user, setUser] = useState<User | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [roomFilter, setRoomFilter] = useState<string>('all');
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));

  const [showModal, setShowModal] = useState(false);
  const [editingBooking, setEditingBooking] = useState<Booking | null>(null);
  const [formError, setFormError] = useState('');
  const [formLoading, setFormLoading] = useState(false);
  const [formData, setFormData] = useState({
    roomId: '', title: '', description: '', date: '', startHour: 9, endHour: 10,
  });

  const router = useRouter();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (!currentUser) router.push('/login');
      else {
        setUser(currentUser);
        loadData(currentUser.uid);
      }
    });
    return () => unsubscribe();
  }, [router]);

  const loadData = async (uid: string) => {
    const allRooms = await fetchRooms();
    const myRooms = allRooms.filter((r: Room) => r.members?.[uid]);
    setRooms(myRooms);
    const myBookings = await fetchBookingsForRooms(myRooms.map((r: Room) => r.id));
    setBookings(myBookings);
    setLoading(false);
  };

  const refresh = () => user && loadData(user.uid);
  const isAdminOf = (roomId: string) => {
    const room = rooms.find(r => r.id === roomId);
    return !!user && room?.members?.[user.uid] === 'admin';
  };
  const roomName = (roomId: string) => rooms.find(r => r.id === roomId)?.name || 'Кімната';

  const weekDays = useMemo(() => (
    Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      return d;
    })
  ), [weekStart]);

  const hours = Array.from({ length: DAY_END - DAY_START }, (_, i) => DAY_START + i);

  const bookingsForDay = (day: Date) =>
    bookings.filter(b => {
      if (roomFilter !== 'all' && b.roomId !== roomFilter) return false;
      const d = new Date(b.startTime);
      return d.toDateString() === day.toDateString();
    });

  const openCreateModal = (presetDate?: Date, presetHour?: number) => {
    setEditingBooking(null);
    setFormError('');
    const adminRooms = rooms.filter(r => isAdminOf(r.id));
    setFormData({
      roomId: adminRooms[0]?.id || '',
      title: '',
      description: '',
      date: (presetDate || new Date()).toISOString().slice(0, 10),
      startHour: presetHour ?? 9,
      endHour: (presetHour ?? 9) + 1,
    });
    setShowModal(true);
  };

  const openEditModal = (booking: Booking) => {
    setEditingBooking(booking);
    setFormError('');
    setFormData({
      roomId: booking.roomId,
      title: booking.title,
      description: booking.description || '',
      date: new Date(booking.startTime).toISOString().slice(0, 10),
      startHour: new Date(booking.startTime).getHours(),
      endHour: new Date(booking.endTime).getHours(),
    });
    setShowModal(true);
  };

  const toTimestamp = (date: string, hour: number) => new Date(`${date}T${String(hour).padStart(2, '0')}:00:00`).getTime();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError('');
    setFormLoading(true);
    const startTime = toTimestamp(formData.date, formData.startHour);
    const endTime = toTimestamp(formData.date, formData.endHour);

    try {
      if (editingBooking) {
        await updateBooking(editingBooking.id, formData.roomId, {
          title: formData.title, description: formData.description, startTime, endTime,
        });
      } else {
        await createBooking({
          roomId: formData.roomId, title: formData.title, description: formData.description,
          startTime, endTime, createdBy: user.uid,
        });
      }
      setShowModal(false);
      refresh();
    } catch (err: any) {
      setFormError(err.message || 'Помилка. Спробуйте ще раз.');
    } finally {
      setFormLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Скасувати бронювання?')) {
      await deleteBooking(id);
      refresh();
    }
  };

  const handleJoinToggle = async (booking: Booking) => {
    if (!user) return;
    if (booking.attendees?.includes(user.uid)) await leaveBooking(booking.id, user.uid);
    else await joinBooking(booking.id, user.uid);
    refresh();
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-gray-400">Завантаження...</div>;
  }

  const rangeLabel = `${weekDays[0].toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' })} – ${weekDays[6].toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' })}`;

  return (
    <div className="min-h-screen bg-[#fafaf9]">
      <nav className="bg-white/80 backdrop-blur border-b border-gray-100 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-8 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500" />
            <h1 className="text-xl font-bold text-gray-900">MeetSpace</h1>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/rooms" className="text-sm bg-indigo-600 text-white px-3 py-1.5 rounded-lg hover:bg-indigo-700 transition">
              Додати кімнату
            </Link>
            <span className="text-sm text-gray-400">{user?.email}</span>
            <button onClick={() => signOut(auth)} className="text-sm text-gray-500 hover:text-rose-600 transition">
              Вийти
            </button>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-8 py-8 flex gap-6">
        <aside className="w-64 shrink-0">
          <button
            onClick={() => openCreateModal()}
            disabled={!rooms.some(r => isAdminOf(r.id))}
            className="w-full mb-6 bg-gray-900 text-white py-3 rounded-2xl font-medium hover:bg-gray-800 transition disabled:bg-gray-300"
          >
            + Нова подія
          </button>

          <div className="bg-white rounded-3xl p-5 border border-gray-100">
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Кімнати</h3>
            <div
              onClick={() => setRoomFilter('all')}
              className={`flex items-center gap-2 py-2.5 px-3 rounded-xl cursor-pointer transition text-sm ${
                roomFilter === 'all' ? 'bg-gray-100 font-medium text-gray-900' : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              Усі кімнати
            </div>
            {rooms.map(room => {
              const c = colorFor(room.id, rooms);
              return (
                <div
                  key={room.id}
                  onClick={() => setRoomFilter(room.id)}
                  className={`flex items-center gap-2 py-2.5 px-3 rounded-xl cursor-pointer transition text-sm ${
                    roomFilter === room.id ? 'bg-gray-100 font-medium text-gray-900' : 'text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${c.dot}`} />
                  {room.name}
                </div>
              );
            })}
          </div>
        </aside>

        <div className="flex-1 bg-[#e4e4e4] rounded-3xl border border-gray-100 overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setWeekStart(d => { const nd = new Date(d); nd.setDate(nd.getDate() - 7); return nd; })}
                className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500"
              >‹</button>
              <button
                onClick={() => setWeekStart(d => { const nd = new Date(d); nd.setDate(nd.getDate() + 7); return nd; })}
                className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500"
              >›</button>
              <span className="text-sm font-medium text-gray-700 capitalize">{rangeLabel}</span>
            </div>
            <button
              onClick={() => setWeekStart(startOfWeek(new Date()))}
              className="text-xs px-3 py-1.5 rounded-full border border-gray-200 text-gray-500 hover:bg-gray-50"
            >
              Сьогодні
            </button>
          </div>

          <div className="overflow-x-auto">
            <div className="grid grid-cols-[56px_repeat(7,1fr)] min-w-225">
              <div />
              {weekDays.map(day => {
                const isToday = day.toDateString() === new Date().toDateString();
                return (
                  <div key={day.toISOString()} className="text-center py-3 border-b border-gray-100">
                    <div className="text-xs text-gray-400">{WEEKDAYS[(day.getDay() + 6) % 7]}</div>
                    <div className={`inline-flex items-center justify-center w-8 h-8 rounded-full text-sm mt-1 ${
                      isToday ? 'bg-gray-900 text-white font-semibold' : 'text-gray-700'
                    }`}>
                      {day.getDate()}
                    </div>
                  </div>
                );
              })}

              <div className="relative">
                {hours.map(h => (
                  <div key={h} className="h-16 text-right pr-2 text-xs text-gray-400 -translate-y-2">{h}:00</div>
                ))}
              </div>

              {weekDays.map(day => (
                <div
                  key={day.toISOString()}
                  className="relative border-l border-gray-100"
                  style={{ height: hours.length * HOUR_HEIGHT }}
                >
                  {hours.map((h, i) => (
                    <div
                      key={h}
                      onClick={() => rooms.some(r => isAdminOf(r.id)) && openCreateModal(day, h)}
                      className="absolute left-0 right-0 border-b border-gray-50 hover:bg-gray-50/70 cursor-pointer transition"
                      style={{ top: i * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                    />
                  ))}

                  {bookingsForDay(day).map(booking => {
                    const c = colorFor(booking.roomId, rooms);
                    const startH = new Date(booking.startTime).getHours() + new Date(booking.startTime).getMinutes() / 60;
                    const endH = new Date(booking.endTime).getHours() + new Date(booking.endTime).getMinutes() / 60;
                    const top = (startH - DAY_START) * HOUR_HEIGHT;
                    const height = Math.max((endH - startH) * HOUR_HEIGHT - 4, 28);
                    const joined = !!user && booking.attendees?.includes(user.uid);

                    return (
                      <div
                        key={booking.id}
                        onClick={(e) => { e.stopPropagation(); isAdminOf(booking.roomId) && openEditModal(booking); }}
                        className={`absolute left-1 right-1 rounded-xl px-3 py-1.5 border ${c.bg} ${c.text} ${c.border} overflow-hidden shadow-sm hover:shadow transition cursor-pointer`}
                        style={{ top, height }}
                      >
                        <p className="text-xs font-semibold truncate">{booking.title}</p>
                        <p className="text-[11px] opacity-80 truncate">{roomName(booking.roomId)}</p>
                        {height > 50 && (
                          <div className="flex gap-1 mt-1" onClick={e => e.stopPropagation()}>
                            <button
                              onClick={() => handleJoinToggle(booking)}
                              className="text-[10px] px-2 py-0.5 rounded-full bg-white/70 hover:bg-white transition"
                            >
                              {joined ? 'Вийти' : 'Долучитись'}
                            </button>
                            {isAdminOf(booking.roomId) && (
                              <button
                                onClick={() => handleDelete(booking.id)}
                                className="text-[10px] px-2 py-0.5 rounded-full bg-white/70 hover:bg-white transition"
                              >
                                Скасувати
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-8 rounded-3xl w-full max-w-md shadow-2xl">
            <h2 className="text-2xl font-bold mb-6 text-gray-900">
              {editingBooking ? 'Редагувати подію' : 'Нова подія'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <select
                value={formData.roomId}
                onChange={e => setFormData({ ...formData, roomId: e.target.value })}
                required
                className="w-full p-4 border border-gray-200 rounded-2xl bg-gray-50"
              >
                <option value="" disabled>Оберіть кімнату</option>
                {rooms.filter(r => isAdminOf(r.id)).map(r => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
              <input
                type="text" placeholder="Назва" value={formData.title}
                onChange={e => setFormData({ ...formData, title: e.target.value })}
                required className="w-full p-4 border border-gray-200 rounded-2xl bg-gray-50"
              />
              <textarea
                placeholder="Опис (необов'язково)" value={formData.description}
                onChange={e => setFormData({ ...formData, description: e.target.value })}
                className="w-full p-4 border border-gray-200 rounded-2xl bg-gray-50 h-20"
              />
              <input
                type="date" value={formData.date}
                onChange={e => setFormData({ ...formData, date: e.target.value })}
                required className="w-full p-4 border border-gray-200 rounded-2xl bg-gray-50"
              />
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="text-xs text-gray-400 mb-1 block">Початок</label>
                  <select
                    value={formData.startHour}
                    onChange={e => setFormData({ ...formData, startHour: +e.target.value })}
                    className="w-full p-4 border border-gray-200 rounded-2xl bg-gray-50"
                  >
                    {hours.map(h => <option key={h} value={h}>{h}:00</option>)}
                  </select>
                </div>
                <div className="flex-1">
                  <label className="text-xs text-gray-400 mb-1 block">Кінець</label>
                  <select
                    value={formData.endHour}
                    onChange={e => setFormData({ ...formData, endHour: +e.target.value })}
                    className="w-full p-4 border border-gray-200 rounded-2xl bg-gray-50"
                  >
                    {hours.map(h => <option key={h} value={h + 1}>{h + 1}:00</option>)}
                  </select>
                </div>
              </div>

              {formError && <p className="text-rose-500 text-sm">{formError}</p>}

              <div className="flex gap-4 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="flex-1 py-3 border border-gray-200 rounded-2xl text-gray-600">
                  Скасувати
                </button>
                <button type="submit" disabled={formLoading} className="flex-1 py-3 bg-gray-900 text-white rounded-2xl hover:bg-gray-800 disabled:bg-gray-300">
                  {formLoading ? 'Збереження...' : 'Зберегти'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}