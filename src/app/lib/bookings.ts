import {
  collection, addDoc, getDocs, doc, updateDoc, deleteDoc,
  query, where, arrayUnion, arrayRemove,
} from 'firebase/firestore';
import { db } from './firebase';
import { Booking } from './types';

export async function fetchBookingsForRoom(roomId: string): Promise<Booking[]> {
  const q = query(collection(db, 'bookings'), where('roomId', '==', roomId));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Booking));
}

export async function fetchBookingsForRooms(roomIds: string[]): Promise<Booking[]> {
  if (roomIds.length === 0) return [];
  // Firestore 'in' обмежений 30 значеннями - достатньо для цього масштабу
  const q = query(collection(db, 'bookings'), where('roomId', 'in', roomIds));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Booking));
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number) {
  return aStart < bEnd && aEnd > bStart;
}

export async function hasConflict(
  roomId: string,
  startTime: number,
  endTime: number,
  excludeBookingId?: string
): Promise<boolean> {
  const existing = await fetchBookingsForRoom(roomId);
  return existing.some(b =>
    b.id !== excludeBookingId && overlaps(startTime, endTime, b.startTime, b.endTime)
  );
}

export async function createBooking(data: {
  roomId: string;
  title: string;
  description?: string;
  startTime: number;
  endTime: number;
  createdBy: string;
}) {
  if (data.startTime >= data.endTime) {
    throw new Error('Час завершення має бути пізніше за час початку');
  }
  const conflict = await hasConflict(data.roomId, data.startTime, data.endTime);
  if (conflict) {
    throw new Error('Кімната вже заброньована на цей час');
  }
  return addDoc(collection(db, 'bookings'), {
    ...data,
    attendees: [data.createdBy],
    createdAt: Date.now(),
  });
}

export async function updateBooking(
  id: string,
  roomId: string,
  data: { title: string; description?: string; startTime: number; endTime: number }
) {
  if (data.startTime >= data.endTime) {
    throw new Error('Час завершення має бути пізніше за час початку');
  }
  const conflict = await hasConflict(roomId, data.startTime, data.endTime, id);
  if (conflict) {
    throw new Error('Кімната вже заброньована на цей час');
  }
  return updateDoc(doc(db, 'bookings', id), data);
}

export async function deleteBooking(id: string) {
  return deleteDoc(doc(db, 'bookings', id));
}

export async function joinBooking(id: string, uid: string) {
  return updateDoc(doc(db, 'bookings', id), { attendees: arrayUnion(uid) });
}

export async function leaveBooking(id: string, uid: string) {
  return updateDoc(doc(db, 'bookings', id), { attendees: arrayRemove(uid) });
}