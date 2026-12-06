import io
from zipfile import ZipFile

import pytest
from fastapi import HTTPException
from openpyxl import Workbook

from app.modules.users.student_import import MAX_FILE_BYTES, parse_roster

HEADER = "student_code,full_name,email\n"


def test_csv_bom_unicode_and_leading_zero_codes():
    rows = parse_roster(("\ufeff" + HEADER + "00123, Nguyễn Văn A , ST001@Example.edu.vn \n").encode(), "roster.CSV")
    assert (rows[0].student_code, rows[0].full_name, rows[0].email) == ("00123", "Nguyễn Văn A", "st001@example.edu.vn")
    assert rows[0].status == "valid"


def test_rows_explain_invalid_fields_and_duplicates_without_losing_valid_rows():
    rows = parse_roster((HEADER + "001,A,one@example.edu.vn\n002,B,ONE@example.edu.vn\n001,C,three@example.edu.vn\n003,D,bad-email\n004,,four@example.edu.vn\n=SUM(1),E,five@example.edu.vn\n").encode(), "test.csv")
    assert [row.status for row in rows] == ["valid", "duplicate", "duplicate", "invalid", "invalid", "invalid"]
    assert rows[-1].messages


@pytest.mark.parametrize("content,name", [(b"x", "x.xls"), (b"x", "x.xlsx"), (b"", "x.csv"), (b"\xff", "x.csv"),
    (b"email,email,full_name\na,b,c", "x.csv"), (HEADER.encode(), "x.csv"), (b"x" * (MAX_FILE_BYTES + 1), "x.csv")])
def test_bad_uploads_are_rejected(content, name):
    with pytest.raises(HTTPException):
        parse_roster(content, name)


def test_row_limit_is_enforced():
    with pytest.raises(HTTPException, match="500"):
        parse_roster((HEADER + "1,A,one@example.edu.vn\n" * 501).encode(), "too-many.csv")


def test_excel_preserves_text_and_formatted_codes_and_rejects_formulas():
    workbook = Workbook()
    sheet = workbook.active
    sheet.append(["student_code", "full_name", "email"])
    sheet.append(["00123", "Nguyễn Văn A", "one@example.edu.vn"])
    sheet.append([124, "Trần Thị B", "two@example.edu.vn"])
    sheet["A3"].number_format = "00000"
    sheet.append(["00125", "=SUM(1,2)", "three@example.edu.vn"])
    output = io.BytesIO(); workbook.save(output)
    rows = parse_roster(output.getvalue(), "students.xlsx")
    assert [row.student_code for row in rows] == ["00123", "00124", "00125"]
    assert [row.status for row in rows] == ["valid", "valid", "invalid"]


def test_excel_zip_bomb_size_is_bounded_before_xml_parsing():
    output = io.BytesIO()
    with ZipFile(output, "w", compression=8) as archive:
        archive.writestr("large.xml", b"x" * (21 * 1024 * 1024))
    with pytest.raises(HTTPException, match="giải nén"):
        parse_roster(output.getvalue(), "large.xlsx")
