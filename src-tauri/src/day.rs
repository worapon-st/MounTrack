//! A day on the calendar, without a time or a time zone.

/// Days since 1 January 1970.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Day(pub i64);

impl Day {
    /// Reads `YYYY-MM-DD`. None when there is no such day.
    pub fn read(text: &str) -> Option<Self> {
        let mut parts = text.split('-').map(str::parse::<i64>);
        let (Some(Ok(year)), Some(Ok(month)), Some(Ok(day)), None) =
            (parts.next(), parts.next(), parts.next(), parts.next())
        else {
            return None;
        };
        let found = Self::new(year, month, day);
        ((1..=12).contains(&month) && found.to_string() == text).then_some(found)
    }

    /// `month` is 1 to 12. A day after the end of the month runs into the next one.
    /// The way of counting is Howard Hinnant's days_from_civil, with years from March.
    pub fn new(year: i64, month: i64, day: i64) -> Self {
        let year = if month <= 2 { year - 1 } else { year };
        let (era, of_era) = (year.div_euclid(400), year.rem_euclid(400));
        let of_year = (153 * ((month + 9) % 12) + 2) / 5 + day - 1;
        Self(era * 146_097 + of_era * 365 + of_era / 4 - of_era / 100 + of_year - 719_468)
    }

    pub fn parts(self) -> (i64, i64, i64) {
        let days = self.0 + 719_468;
        let (era, of_era) = (days.div_euclid(146_097), days.rem_euclid(146_097));
        let year = (of_era - of_era / 1460 + of_era / 36_524 - of_era / 146_096) / 365;
        let of_year = of_era - (365 * year + year / 4 - year / 100);
        let from_march = (5 * of_year + 2) / 153;
        let month = if from_march < 10 { from_march + 3 } else { from_march - 9 };
        let day = of_year - (153 * from_march + 2) / 5 + 1;
        (year + era * 400 + i64::from(month <= 2), month, day)
    }

    /// 0 for Monday to 6 for Sunday.
    pub fn weekday(self) -> i64 {
        (self.0 + 3).rem_euclid(7)
    }

    /// The day in that month, or its last day when the month is shorter.
    pub fn in_month(year: i64, month: i64, day: i64) -> Self {
        let next = if month == 12 { Self::new(year + 1, 1, 1) } else { Self::new(year, month + 1, 1) };
        Self::new(year, month, day).min(Self(next.0 - 1))
    }
}

impl std::fmt::Display for Day {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        let (year, month, day) = self.parts();
        write!(f, "{year:04}-{month:02}-{day:02}")
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn counts_every_day_the_way_sqlite_does() {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        let mut query = conn
            .prepare(
                "WITH RECURSIVE d(n) AS (SELECT -40000 UNION ALL SELECT n + 1 FROM d WHERE n < 60000)
                 SELECT n, date(n * 86400, 'unixepoch'), strftime('%u', n * 86400, 'unixepoch') FROM d",
            )
            .unwrap();
        let mut rows = query.query([]).unwrap();
        while let Some(row) = rows.next().unwrap() {
            let (number, text, weekday): (i64, String, String) =
                (row.get(0).unwrap(), row.get(1).unwrap(), row.get(2).unwrap());
            assert_eq!(Day(number).to_string(), text);
            assert_eq!(Day::read(&text), Some(Day(number)));
            assert_eq!((Day(number).weekday() + 1).to_string(), weekday, "{text}");
        }
    }

    #[test]
    fn refuses_what_is_not_a_day() {
        for bad in ["", "2026-13-01", "2026-00-10", "2027-02-29", "2026-1-5", "2026-12-25-1", "tomorrow"] {
            assert_eq!(Day::read(bad), None, "{bad}");
        }
    }
}
