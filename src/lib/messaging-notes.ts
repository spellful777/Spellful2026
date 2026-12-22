export const maxNoteLength = 60;

export interface MessagingNote {
  text: string;
  expiresAt: number;
}

export interface NoteMember {
  id: string;
  name: string | null;
  username: string | null;
  image: string | null;
  note: MessagingNote | null;
  online: boolean;
}
