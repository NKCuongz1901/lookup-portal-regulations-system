from datetime import date, datetime, timezone

import pytest

from app.modules.documents import validity

TODAY = date(2026, 11, 28)


@pytest.mark.parametrize("start,end,replacement,has_replacement,expected", [
    (None, None, None, False, "unknown"),
    (None, date(2027, 1, 1), None, False, "unknown"),
    (None, date(2026, 11, 27), None, False, "expired"),
    (TODAY, TODAY, None, False, "effective"),
    (date(2026, 11, 29), None, None, False, "not_yet_effective"),
    (date(2025, 1, 1), None, None, False, "effective"),
    (date(2025, 1, 1), TODAY, None, False, "effective"),
    (date(2025, 1, 1), date(2026, 11, 27), None, False, "expired"),
    (date(2025, 1, 1), None, date(2026, 11, 29), True, "effective"),
    (date(2025, 1, 1), None, TODAY, True, "replaced"),
    (None, None, TODAY, True, "replaced"),
    (date(2025, 1, 1), date(2026, 11, 27), TODAY, True, "replaced"),
    (date(2025, 1, 1), None, None, True, "unknown"),
    (date(2025, 1, 1), date(2026, 11, 27), None, True, "expired"),
])
def test_effective_dates_are_inclusive_and_replacement_has_priority(start, end, replacement, has_replacement, expected):
    assert validity.calculate_status(start, end, TODAY, replacement, has_replacement=has_replacement) == expected


def test_today_uses_vietnam_calendar_not_server_utc(monkeypatch):
    class Clock:
        @staticmethod
        def now(zone):
            return datetime(2026, 11, 27, 17, 0, tzinfo=timezone.utc).astimezone(zone)
    monkeypatch.setattr(validity, "datetime", Clock)
    assert validity.vietnam_today() == TODAY
