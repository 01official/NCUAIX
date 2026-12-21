/**
 * Pure local-date seasonal countdown helper for the Winter Pine scene
 * and the 3D Christmas Storybook almanac.
 */

function toLocalDayStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function diffDays(fromDay, toDay) {
  return Math.round((toDay.getTime() - fromDay.getTime()) / 86_400_000);
}

/**
 * Compute festive countdown strings and numeric day deltas.
 */
export function getSeasonalCountdown(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth() + 1; // 1..12
  const day = now.getDate();

  const today = toLocalDayStart(now);
  const eveDate = new Date(year, 11, 24);
  const xmasDate = new Date(year, 11, 25);

  const daysToEve = diffDays(today, eveDate);
  const daysToXmas = diffDays(today, xmasDate);

  let shortLabel = '冬夜星愿季';
  let almanacCountdownLine = '点亮枝头微灯，在冬夜星空下写下一封寄往来年的心愿。';

  if (month === 12 && day < 24) {
    if (daysToEve === 1) {
      shortLabel = '明日平安夜';
      almanacCountdownLine = '明日便是平安夜 · 距圣诞节还有 2 日';
    } else {
      shortLabel = `距平安夜 ${daysToEve} 天`;
      almanacCountdownLine = `距平安夜点灯还有 ${daysToEve} 日 · 距圣诞节 ${daysToXmas} 日`;
    }
  } else if (month === 12 && day === 24) {
    shortLabel = '今夜平安夜';
    almanacCountdownLine = '今夜平安夜 · 愿灯火长明，星河如期落入掌心';
  } else if (month === 12 && day === 25) {
    shortLabel = '圣诞快乐';
    almanacCountdownLine = '圣诞快乐 · 愿所有被挂上枝头的心愿都有回响';
  } else if (month === 12 && day > 25) {
    const newYearDate = new Date(year + 1, 0, 1);
    const daysToNewYear = diffDays(today, newYearDate);
    shortLabel = '冬夜守岁';
    almanacCountdownLine = `圣诞余暖未散 · 距 ${year + 1} 年新年还有 ${daysToNewYear} 日`;
  }

  return {
    year,
    daysToEve,
    daysToXmas,
    shortLabel,
    bookCoverNote: `${year} 圣诞特辑 · ${shortLabel}`,
    almanacTitle: '冬至与圣诞星辰历',
    almanacCountdownLine,
  };
}
