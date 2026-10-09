import type { Role } from "@/config/site";

export interface User {
  id: string;
  email: string | null;
  phone: string | null;
  name: string;
  avatar: string | null;
  role: Role;
  date_joined: string;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}
