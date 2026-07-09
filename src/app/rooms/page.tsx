'use client';

import { useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useRouter } from 'next/navigation';
import {
  fetchRooms, createRoom, updateRoom, deleteRoom,
  findUserByEmail, addMemberToRoom, removeMemberFromRoom,
} from '../lib/room';
import { Room, Role } from '../lib/types';

export default function RoomsPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);

  const [showRoomModal, setShowRoomModal] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [formData, setFormData] = useState({ name: '', description: '', capacity: 4 });

  const [membersRoom, setMembersRoom] = useState<Room | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('user');
  const [inviteError, setInviteError] = useState('');
  const [inviteLoading, setInviteLoading] = useState(false);

  const router = useRouter();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) {
        router.push('/login');
      } else {
        setUid(user.uid);
        loadRooms();
      }
    });
    return () => unsubscribe();
  }, [router]);

  const loadRooms = async () => {
    const all = await fetchRooms();
    setRooms(all);
    setLoading(false);
  };

  
  const myRooms = rooms.filter(r => uid && r.members?.[uid]);
  const isAdmin = (room: Room) => !!uid && room.members?.[uid] === 'admin';

  const openCreateModal = () => {
    setEditingRoom(null);
    setFormData({ name: '', description: '', capacity: 4 });
    setShowRoomModal(true);
  };

  const openEditModal = (room: Room) => {
    setEditingRoom(room);
    setFormData({ name: room.name, description: room.description, capacity: room.capacity });
    setShowRoomModal(true);
  };

  const handleSubmitRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return;

    if (editingRoom) {
      await updateRoom(editingRoom.id, formData);
    } else {
      await createRoom({ ...formData, ownerId: uid });
    }
    setShowRoomModal(false);
    loadRooms();
  };

  const handleDeleteRoom = async (id: string) => {
    if (confirm('Видалити кімнату? Це також вплине на всі бронювання в ній.')) {
      await deleteRoom(id);
      loadRooms();
    }
  };

  const openMembersModal = (room: Room) => {
    setMembersRoom(room);
    setInviteEmail('');
    setInviteRole('user');
    setInviteError('');
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!membersRoom) return;
    setInviteError('');
    setInviteLoading(true);

    try {
      const foundUser = await findUserByEmail(inviteEmail);
      if (!foundUser) {
        setInviteError('Користувача з таким email не знайдено. Він має спершу зареєструватись.');
        return;
      }
      if (membersRoom.members?.[foundUser.uid]) {
        setInviteError('Цей користувач вже є учасником кімнати.');
        return;
      }
      await addMemberToRoom(membersRoom.id, foundUser.uid, inviteRole);
      const updated = await fetchRooms();
      setRooms(updated);
      setMembersRoom(updated.find((r: Room) => r.id === membersRoom.id) || null);
      setInviteEmail('');
    } catch {
      setInviteError('Помилка. Спробуйте ще раз.');
    } finally {
      setInviteLoading(false);
    }
  };

  const handleRemoveMember = async (memberUid: string) => {
    if (!membersRoom) return;
    if (memberUid === membersRoom.ownerId) {
      alert('Не можна видалити власника кімнати.');
      return;
    }
    await removeMemberFromRoom(membersRoom.id, memberUid);
    const updated = await fetchRooms();
    setRooms(updated);
    setMembersRoom(updated.find((r: Room) => r.id === membersRoom.id) || null);
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-gray-500">Завантаження...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-10">
          <h1 className="text-4xl font-bold text-gray-900">Переговорні кімнати</h1>
          <button
            onClick={openCreateModal}
            className="bg-indigo-600 text-white px-6 py-3 rounded-2xl hover:bg-indigo-700 transition font-medium"
          >
            + Додати кімнату
          </button>
        </div>

        {myRooms.length === 0 ? (
          <p className="text-center text-gray-500 py-20">
            Ви поки не є учасником жодної кімнати. Створіть свою першу кімнату.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {myRooms.map(room => (
              <div key={room.id} className="bg-white p-6 rounded-3xl shadow hover:shadow-lg transition-all border border-gray-100">
                <div className="flex justify-between items-start mb-2">
                  <h3 className="text-2xl font-semibold text-gray-900">{room.name}</h3>
                  <span className={`text-xs px-3 py-1 rounded-full font-medium ${
                    isAdmin(room) ? 'bg-indigo-50 text-indigo-600' : 'bg-gray-100 text-gray-500'
                  }`}>
                    {isAdmin(room) ? 'Admin' : 'User'}
                  </span>
                </div>
                <p className="text-gray-600 mb-4">{room.description || 'Без опису'}</p>
                <p className="text-gray-500 mb-4">
                  Місткість: <span className="font-medium text-gray-800">{room.capacity}</span> осіб ·{' '}
                  {Object.keys(room.members || {}).length} учасник(ів)
                </p>

                <div className="flex gap-2">
                  <button
                    onClick={() => openMembersModal(room)}
                    className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 rounded-xl text-gray-700 text-sm font-medium transition"
                  >
                    Учасники
                  </button>
                  {isAdmin(room) && (
                    <>
                      <button
                        onClick={() => openEditModal(room)}
                        className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 rounded-xl text-gray-700 text-sm font-medium transition"
                      >
                        Редагувати
                      </button>
                      <button
                        onClick={() => handleDeleteRoom(room.id)}
                        className="flex-1 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl text-sm font-medium transition"
                      >
                        Видалити
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showRoomModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-8 rounded-3xl w-full max-w-md shadow-2xl">
            <h2 className="text-2xl font-bold mb-6 text-gray-900">
              {editingRoom ? 'Редагувати кімнату' : 'Нова кімната'}
            </h2>
            <form onSubmit={handleSubmitRoom} className="space-y-5">
              <input
                type="text" placeholder="Назва кімнати" value={formData.name}
                onChange={e => setFormData({ ...formData, name: e.target.value })}
                required className="w-full p-4 border border-gray-300 rounded-2xl"
              />
              <textarea
                placeholder="Опис" value={formData.description}
                onChange={e => setFormData({ ...formData, description: e.target.value })}
                className="w-full p-4 border border-gray-300 rounded-2xl h-28"
              />
              <input
                type="number" min={1} placeholder="Місткість" value={formData.capacity}
                onChange={e => setFormData({ ...formData, capacity: +e.target.value })}
                className="w-full p-4 border border-gray-300 rounded-2xl"
              />
              <div className="flex gap-4 pt-2">
                <button type="button" onClick={() => setShowRoomModal(false)} className="flex-1 py-3 border border-gray-300 rounded-2xl">
                  Скасувати
                </button>
                <button type="submit" className="flex-1 py-3 bg-indigo-600 text-white rounded-2xl hover:bg-indigo-700">
                  Зберегти
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {membersRoom && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-8 rounded-3xl w-full max-w-md shadow-2xl">
            <h2 className="text-2xl font-bold mb-6 text-gray-900">Учасники — {membersRoom.name}</h2>

            <div className="space-y-3 mb-6 max-h-56 overflow-y-auto">
              {Object.entries(membersRoom.members || {}).map(([memberUid, role]) => (
                <div key={memberUid} className="flex justify-between items-center bg-gray-50 px-4 py-3 rounded-xl">
                  <div>
                    <p className="text-sm text-gray-800 truncate max-w-[200px]">{memberUid}</p>
                    <span className="text-xs text-gray-500">{role === 'admin' ? 'Admin' : 'User'}</span>
                  </div>
                  {isAdmin(membersRoom) && memberUid !== membersRoom.ownerId && (
                    <button
                      onClick={() => handleRemoveMember(memberUid)}
                      className="text-red-500 hover:text-red-700 text-sm"
                    >
                      Видалити
                    </button>
                  )}
                </div>
              ))}
            </div>

            {isAdmin(membersRoom) && (
              <form onSubmit={handleInvite} className="space-y-3 border-t pt-5">
                <input
                  type="email" placeholder="Email користувача" value={inviteEmail}
                  onChange={e => setInviteEmail(e.target.value)}
                  required className="w-full p-3 border border-gray-300 rounded-xl"
                />
                <select
                  value={inviteRole}
                  onChange={e => setInviteRole(e.target.value as Role)}
                  className="w-full p-3 border border-gray-300 rounded-xl"
                >
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                </select>
                {inviteError && <p className="text-red-500 text-sm">{inviteError}</p>}
                <button
                  type="submit" disabled={inviteLoading}
                  className="w-full py-3 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:bg-gray-400"
                >
                  {inviteLoading ? 'Додавання...' : 'Запросити'}
                </button>
              </form>
            )}

            <button
              onClick={() => setMembersRoom(null)}
              className="w-full mt-4 py-2.5 text-gray-500 hover:text-gray-700 text-sm"
            >
              Закрити
            </button>
          </div>
        </div>
      )}
    </div>
  );
}