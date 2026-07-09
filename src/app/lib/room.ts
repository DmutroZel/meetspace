import {
  collection, addDoc, getDocs, doc, updateDoc, deleteDoc,
  query, where, getDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import { Room, Role, UserProfile } from './types';

export async function fetchRooms(): Promise<Room[]> {
  const snapshot = await getDocs(collection(db, 'rooms'));
  return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Room));
}

export async function createRoom(data: {
  name: string;
  description: string;
  capacity: number;
  ownerId: string;
}) {
  return addDoc(collection(db, 'rooms'), {
    name: data.name,
    description: data.description,
    capacity: data.capacity,
    ownerId: data.ownerId,
    members: { [data.ownerId]: 'admin' as Role },
    createdAt: Date.now(),
  });
}

export async function updateRoom(id: string, data: Partial<Room>) {
  return updateDoc(doc(db, 'rooms', id), data);
}

export async function deleteRoom(id: string) {
  return deleteDoc(doc(db, 'rooms', id));
}

export async function findUserByEmail(email: string): Promise<UserProfile | null> {
  const q = query(collection(db, 'users'), where('email', '==', email.trim().toLowerCase()));
  const snapshot = await getDocs(q);
  if (snapshot.empty) return null;
  const d = snapshot.docs[0];
  return { uid: d.id, ...d.data() } as UserProfile;
}

export async function addMemberToRoom(roomId: string, uid: string, role: Role) {
  const roomRef = doc(db, 'rooms', roomId);
  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) throw new Error('Кімнату не знайдено');
  const room = roomSnap.data() as Room;
  const members = { ...room.members, [uid]: role };
  return updateDoc(roomRef, { members });
}

export async function removeMemberFromRoom(roomId: string, uid: string) {
  const roomRef = doc(db, 'rooms', roomId);
  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) throw new Error('Кімнату не знайдено');
  const room = roomSnap.data() as Room;
  const members = { ...room.members };
  delete members[uid];
  return updateDoc(roomRef, { members });
}