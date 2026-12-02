// 오늘 정리 글을 묶음·번호로 나눈다(#1044). 서버 지시문(DAILY_INSTRUCTIONS)이 정한 줄 머리를 읽는다:
//   '# 제목' = 묶음, '1. 회사 — 할 일' = 먼저 할 일, '   이유: …'·'   첫마디: …' = 바로 위 할 일의 덧줄,
//   '- …' = 점 줄. 그 밖의 줄은 글 줄로 둔다.
// '# ' 제목이 하나도 없으면 null — 화면은 지금처럼 글을 그대로 보인다(옛 글·모양이 어긋난 답).

export interface DailyStep {
  kind: 'step';
  number: string;
  head: string;
  reason?: string;
  opener?: string;
}

export interface DailyLine {
  kind: 'bullet' | 'text';
  text: string;
}

export type DailyItem = DailyStep | DailyLine;

export interface DailySection {
  /** 제목 앞에 글이 먼저 온 경우의 첫 묶음은 제목이 빈 글이다. */
  title: string;
  items: DailyItem[];
}

const HEADER = /^#{1,3}\s+(.+)$/;
const STEP = /^(\d+)[.)]\s+(.+)$/;
const REASON = /^이유\s*[:：]\s*(.*)$/;
const OPENER = /^첫\s*마디\s*[:：]\s*(.*)$/;
const BULLET = /^[-•·]\s+(.+)$/;

function unquote(text: string): string {
  return text.replace(/^["“'‘]+|["”'’]+$/g, '').trim();
}

export function parseDailyBrief(summary: string): DailySection[] | null {
  const sections: DailySection[] = [];
  let current: DailySection | null = null;
  let titled = false;
  const section = () => {
    if (current === null) {
      current = { title: '', items: [] };
      sections.push(current);
    }
    return current;
  };
  for (const raw of summary.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const header = HEADER.exec(line);
    if (header) {
      current = { title: header[1].trim(), items: [] };
      sections.push(current);
      titled = true;
      continue;
    }
    const items = section().items;
    const last = items[items.length - 1];
    const reason = REASON.exec(line);
    const opener = OPENER.exec(line);
    if (last?.kind === 'step' && reason) {
      last.reason = reason[1].trim();
      continue;
    }
    if (last?.kind === 'step' && opener) {
      last.opener = unquote(opener[1]);
      continue;
    }
    const step = STEP.exec(line);
    if (step) {
      items.push({ kind: 'step', number: step[1], head: step[2].trim() });
      continue;
    }
    const bullet = BULLET.exec(line);
    items.push(bullet ? { kind: 'bullet', text: bullet[1].trim() } : { kind: 'text', text: line });
  }
  if (!titled) return null;
  return sections.filter((item) => item.items.length > 0);
}

/** 글을 회사 이름과 나머지 조각으로 나눈다. 긴 이름부터 찾아 "A정밀"이 "A정밀공업" 안에서 잘리지 않게 한다. */
export function splitByNames<T extends { name: string }>(
  text: string,
  sources: T[],
): Array<string | T> {
  const named = sources
    .filter((source) => source.name.trim().length > 0)
    .sort((a, b) => b.name.length - a.name.length);
  if (named.length === 0) return [text];
  const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(${named.map((source) => escape(source.name)).join('|')})`, 'g');
  const byName = new Map(named.map((source) => [source.name, source]));
  return text
    .split(pattern)
    .filter((part) => part.length > 0)
    .map((part) => byName.get(part) ?? part);
}
