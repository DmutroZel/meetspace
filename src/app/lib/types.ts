
export type Role = 'admin' | 'user';

export type UserProfile = {
  uid: string;
  name: string;
  email: string;
  createdAt: number;
};

export type Room = {
  id: string;
  name: string;
  description: string;
  capacity: number;
  ownerId: string;
  members: Record<string, Role>; // uid -> role
  createdAt: number;
};

export type Booking = {
  id: string;
  roomId: string;
  title: string;
  description?: string;
  startTime: number; // unix ms
  endTime: number;   // unix ms
  createdBy: string; 
  attendees: string[]; // uid[] тих, хто приєднався
  createdAt: number;
};