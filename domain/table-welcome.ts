import { z } from 'zod';

/** Szene 00 · Begrüßung (30.11.2026): what the table shows for one evening while no scene runs – a headline, a short
 * plain text and an image. Prepared by the SL in the Storyboard; visible to everyone at the table once the evening runs.
 * A separate SL record per evening (id welcome-<sessionId>), so a rollback loses nothing but the welcome. */
export const welcomeLimits = { title: 120, text: 800 } as const;
const fileId = z.string().regex(/^[A-Za-z0-9_-]{0,100}$/, 'Ungültige Bild-ID.');
export const welcomeDocumentSchema = z.object({
  title: z.string().trim().max(welcomeLimits.title).default(''),
  text: z.string().max(welcomeLimits.text).default(''),
  imageFileId: fileId.default(''),
}).strict();
export type WelcomeDocument = z.infer<typeof welcomeDocumentSchema>;
export type WelcomeView = { sessionId: string; version: number; document: WelcomeDocument };
export const emptyWelcome = (): WelcomeDocument => ({ title: '', text: '', imageFileId: '' });

const sessionId = z.string().regex(/^[A-Za-z0-9:_-]{1,100}$/, 'Ungültiger Spielabend.');
/** version 0 = first save of this evening; afterwards compare-and-set on the stored version. */
export const welcomeCommandSchema = z.object({
  action: z.literal('save'),
  sessionId,
  version: z.number().int().min(0),
  document: welcomeDocumentSchema,
}).strict();
export type WelcomeCommand = z.infer<typeof welcomeCommandSchema>;

export const welcomeId = (session: string) => 'welcome-' + session;

/** What the table shows: the prepared welcome, or – when nothing is prepared – the evening title alone. */
export function tableWelcome(document: WelcomeDocument | null, eveningTitle: string) {
  return { title: document?.title.trim() || eveningTitle || 'Spielabend', text: document?.text.trim() || '', image: !!document?.imageFileId, prepared: !!(document && (document.title.trim() || document.text.trim() || document.imageFileId)) };
}
