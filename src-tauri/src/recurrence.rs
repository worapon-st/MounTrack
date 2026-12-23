//! Which day comes next. `src/lib/recurrence.ts` is the same for the UI, and
//! `src/lib/recurrence.cases.json` holds both to the same answers.

use crate::day::Day;
use crate::model::RepeatRule;

/// The first day of the rule after `after`, counted from the day, week, month or year
/// of `from`. None when that is past the year 9999.
pub fn next(rule: &RepeatRule, from: Day, after: Day) -> Option<Day> {
    let (year, month, _) = from.parts();
    // How many days, weeks and so on from `from` to try. It starts at one that is not too late.
    let turns = |interval: u32, passed: i64, day: &dyn Fn(i64) -> Option<Day>| {
        let step = i64::from(interval.max(1));
        let first = passed.max(0) / step * step;
        [first, first + step].into_iter().find_map(|turn| day(turn).filter(|day| *day > after))
    };
    let (last_year, last_month, _) = after.parts();
    let found = match rule {
        RepeatRule::Day { interval } => turns(*interval, after.0 - from.0, &|turn| Some(Day(from.0 + turn))),
        RepeatRule::Week { interval, days } => {
            let monday = from.0 - from.weekday();
            turns(*interval, (after.0 - monday).div_euclid(7), &|turn| {
                let in_week = days.iter().map(|day| Day(monday + turn * 7 + i64::from(*day)));
                in_week.filter(|day| *day > after).min()
            })
        }
        RepeatRule::Month { interval, day } => {
            let passed = (last_year - year) * 12 + last_month - month;
            turns(*interval, passed, &|turn| {
                let months = month - 1 + turn;
                Some(Day::in_month(year + months / 12, months % 12 + 1, i64::from(*day)))
            })
        }
        RepeatRule::Year { interval, month, day } => turns(*interval, last_year - year, &|turn| {
            Some(Day::in_month(year + turn, i64::from(*month), i64::from(*day)))
        }),
    };
    found.filter(|day| day.parts().0 <= 9999)
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use serde::Deserialize;

    use super::*;

    #[derive(Deserialize)]
    struct Case {
        name: String,
        rule: RepeatRule,
        from: String,
        after: String,
        next: Option<String>,
    }

    #[test]
    fn every_rule_gives_the_day_in_the_table() {
        let cases: Vec<Case> =
            serde_json::from_str(include_str!("../../src/lib/recurrence.cases.json")).unwrap();
        for Case { name, rule, from, after, next: expected } in cases {
            let found = next(&rule, Day::read(&from).unwrap(), Day::read(&after).unwrap());
            assert_eq!(found.map(|day| day.to_string()), expected, "{name}");
        }
    }

    /// Slow and plain: looks at every day one by one.
    fn by_hand(rule: &RepeatRule, from: Day, after: Day) -> Day {
        let (year, month, _) = from.parts();
        let fits = |candidate: Day| {
            let (y, m, d) = candidate.parts();
            let every = |passed: i64, interval: u32| passed >= 0 && passed % i64::from(interval) == 0;
            let last = Day::in_month(y, m, 31).parts().2;
            match rule {
                RepeatRule::Day { interval } => every(candidate.0 - from.0, *interval),
                RepeatRule::Week { interval, days } => {
                    let weeks = (candidate.0 - candidate.weekday() - from.0 + from.weekday()) / 7;
                    every(weeks, *interval) && days.contains(&(candidate.weekday() as u8))
                }
                RepeatRule::Month { interval, day } => {
                    every((y - year) * 12 + m - month, *interval) && d == i64::from(*day).min(last)
                }
                RepeatRule::Year { interval, month, day } => {
                    every(y - year, *interval) && m == i64::from(*month) && d == i64::from(*day).min(last)
                }
            }
        };
        (after.0 + 1..).map(Day).find(|day| fits(*day)).unwrap()
    }

    #[test]
    fn thousands_of_dates_match_a_plain_search_day_by_day() {
        let start = Day::new(2027, 1, 1).0;
        for seed in 0..4000_i64 {
            let interval = 1 + (seed % 4) as u32;
            let rule = match seed % 5 {
                0 => RepeatRule::Day { interval: interval * 3 },
                1 | 2 => RepeatRule::Week { interval, days: vec![(seed % 7) as u8, (seed / 7 % 7) as u8] },
                3 => RepeatRule::Month { interval, day: 1 + (seed / 5 % 31) as u8 },
                _ => {
                    let (month, day) = if seed % 2 == 0 { (2, 29) } else { (1 + (seed % 12) as u8, 30) };
                    RepeatRule::Year { interval, month, day }
                }
            };
            let from = Day(start + seed * 37 % 1500);
            let after = Day(from.0 + seed * 13 % 400);
            assert_eq!(
                next(&rule, from, after),
                Some(by_hand(&rule, from, after)),
                "{rule:?} {from} {after}"
            );
        }
    }
}
