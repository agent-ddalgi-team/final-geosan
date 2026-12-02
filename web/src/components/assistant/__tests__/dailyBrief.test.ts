// 오늘 정리 글 나누기(#1044). 서버 지시문의 줄 머리를 읽는 순수 함수 확인이다.
import { parseDailyBrief, splitByNames } from '../dailyBrief';

describe('parseDailyBrief (#1044)', () => {
  it('제목·번호·덧줄·점 줄을 나누고 빈 줄은 건너뛴다', () => {
    const sections = parseDailyBrief(
      '# 먼저 할 일\n1. 가 — 전화\n   이유: 회신 아직\n\n   첫마디: “안녕하세요”\n# 오래 멈춘 곳\n- 다 — 8/23 뒤로 없음',
    );
    expect(sections).toEqual([
      {
        title: '먼저 할 일',
        items: [
          {
            kind: 'step',
            number: '1',
            head: '가 — 전화',
            reason: '회신 아직',
            opener: '안녕하세요',
          },
        ],
      },
      { title: '오래 멈춘 곳', items: [{ kind: 'bullet', text: '다 — 8/23 뒤로 없음' }] },
    ]);
  });

  it('제목이 없으면 null(화면은 글 그대로), 제목 앞 글은 제목 없는 첫 묶음', () => {
    expect(parseDailyBrief('- 오늘 일정 없음\n- 보류 1곳')).toBeNull();
    const sections = parseDailyBrief('오늘 정리입니다\n# 먼저 할 일\n1. 가 — 전화');
    expect(sections?.[0]).toEqual({
      title: '',
      items: [{ kind: 'text', text: '오늘 정리입니다' }],
    });
  });

  it('할 일 줄이 없는데 나온 이유 줄은 글 줄로 남긴다(버리지 않는다)', () => {
    expect(parseDailyBrief('# 먼저 할 일\n이유: 기록에 없음')?.[0].items).toEqual([
      { kind: 'text', text: '이유: 기록에 없음' },
    ]);
  });
});

describe('splitByNames (#1044)', () => {
  it('긴 이름부터 찾고 특수 문자가 든 이름도 그대로 찾는다', () => {
    const a = { name: '(주)가나' };
    const b = { name: '(주)가나다' };
    expect(splitByNames('(주)가나다와 (주)가나 방문', [a, b])).toEqual([b, '와 ', a, ' 방문']);
  });

  it('이름이 없으면 글 하나', () => {
    expect(splitByNames('글', [])).toEqual(['글']);
  });
});
