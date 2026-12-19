import { useOutletContext } from "react-router";

import type { ListView, Member } from "./members";

/** What `app.members.tsx` loads once and hands to the pages below it. */
export interface MembersContext {
  members: Member[];
  taken: number | null;
  places: number | null;
  now: number;
  error: string;
  view: ListView;
  setView: (view: ListView) => void;
  page: number;
  setPage: (page: number) => void;
}

export const useMembers = () => useOutletContext<MembersContext>();
