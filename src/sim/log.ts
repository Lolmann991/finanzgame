import { newId } from './rng';
import type { GameState, Mail, NewsItem } from './types';

const MAX_NEWS = 200;
const MAX_MAILS = 150;

export function addNews(g: GameState, text: string, companyId: string | null, tone: -1 | 0 | 1): NewsItem {
  const item: NewsItem = { id: newId(g, 'n'), day: g.day, tick: g.tick, text, companyId, tone };
  g.news.unshift(item);
  if (g.news.length > MAX_NEWS) g.news.length = MAX_NEWS;
  return item;
}

export function addMail(g: GameState, from: string, subject: string, body: string, tipId?: string): Mail {
  const mail: Mail = { id: newId(g, 'm'), day: g.day, from, subject, body, read: false, tipId };
  g.mails.unshift(mail);
  if (g.mails.length > MAX_MAILS) g.mails.length = MAX_MAILS;
  return mail;
}

export function fill(text: string, name: string): string {
  return text.split('{name}').join(name);
}
