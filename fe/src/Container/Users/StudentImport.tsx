"use client";
import { useState } from "react";
import { Alert, Button, Drawer, Space, Steps, Table, Tag, Upload } from "antd";
import { DownloadOutlined, InboxOutlined, UploadOutlined } from "@ant-design/icons";
import { importStudents, type StudentImportReport, type StudentImportRow } from "@/apis/userApis";
import { safeCsvCell, studentImportFileError } from "@/ultis/studentImport";

function downloadCsv(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const statuses = { valid: ["Hợp lệ", "blue"], invalid: ["Không hợp lệ", "red"], duplicate: ["Bỏ qua: trùng", "orange"], created: ["Đã tạo", "green"] } as const;

export default function StudentImport({ open, onClose, onImported }: { open: boolean; onClose: () => void; onImported: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<StudentImportReport | null>(null);
  const [completed, setCompleted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function process(preview: boolean) {
    if (!file) return;
    setBusy(true); setError("");
    try {
      const result = await importStudents(file, preview, report?.sha256);
      setReport(result);
      if (!preview) { setCompleted(true); onImported(); }
    } catch (reason) {
      const response = reason as { response?: { data?: { message?: string } } };
      setError(response.response?.data?.message || "Chưa thể xử lý danh sách. Vui lòng thử lại.");
      if (!preview) onImported();
    } finally { setBusy(false); }
  }
  return <Drawer title="Import danh sách sinh viên" open={open} onClose={() => !busy && onClose()} size={1000}
    maskClosable={!busy} closable={!busy} styles={{ wrapper: { maxWidth: "100vw" } }}
    footer={<Space wrap><Button onClick={onClose} disabled={busy}>Đóng</Button>
      {file && !completed && <Button onClick={() => process(true)} loading={busy}>Kiểm tra danh sách</Button>}
      {report && !completed && <Button type="primary" icon={<UploadOutlined />} loading={busy} disabled={!report.valid || report.email_backend === "disabled"} onClick={() => process(false)}>Import {report.valid} sinh viên và gửi lời mời</Button>}
      {report && <Button icon={<DownloadOutlined />} onClick={() => downloadCsv("ket-qua-import-sinh-vien.csv", [
        ["row", "student_code", "full_name", "email", "status", "message"],
        ...report.rows.map(row => [row.row, row.student_code, row.full_name, row.email, row.status, row.messages.join("; ")]),
      ].map(row => row.map(safeCsvCell).join(",")).join("\r\n"))}>Tải kết quả kiểm tra</Button>}
    </Space>}>
    <Steps current={completed ? 2 : report ? 1 : 0} items={[{ title: "Chọn danh sách" }, { title: "Kiểm tra dữ liệu" }, { title: "Gửi lời mời" }]} style={{ marginBottom: 24 }} />
    <Alert type="info" showIcon title="Sử dụng danh sách do nhà trường cung cấp" description="Mã sinh viên lấy từ file, không tự sinh. Chỉ các dòng hợp lệ được tạo mới. Email hoặc mã sinh viên trùng sẽ được bỏ qua, tài khoản hiện có giữ nguyên." style={{ marginBottom: 16 }} />
    <Button icon={<DownloadOutlined />} style={{ marginBottom: 16 }} onClick={() => downloadCsv("mau-danh-sach-sinh-vien.csv", "student_code,full_name,email\r\n222120001,Nguyễn Văn A,sv001@example.edu.vn\r\n222120002,Trần Thị B,sv002@example.edu.vn\r\n")}>Tải file CSV mẫu (dữ liệu minh họa)</Button>
    <Upload.Dragger accept=".csv,.xlsx" maxCount={1} disabled={busy} beforeUpload={selected => {
      const issue = studentImportFileError(selected); setError(issue || "");
      if (issue) return Upload.LIST_IGNORE;
      setFile(selected); setReport(null); setCompleted(false); return false;
    }} fileList={file ? [{ uid: "roster", name: file.name, status: "done" }] : []} onRemove={() => { setFile(null); setReport(null); setCompleted(false); }}>
      <p className="ant-upload-drag-icon"><InboxOutlined /></p><p>Chọn hoặc kéo thả danh sách sinh viên</p>
      <p>CSV UTF-8 / Excel .xlsx · Tối đa 500 dòng, 5 MB</p><p>Cột bắt buộc: student_code, full_name, email. Lưu mã sinh viên dạng Text để giữ số 0 đầu.</p>
    </Upload.Dragger>
    {error && <Alert type="error" showIcon title={error} style={{ marginTop: 16 }} />}
    {report && <div style={{ marginTop: 20 }}>
      {report.email_backend === "disabled" && <Alert type="warning" showIcon title="Chưa cấu hình dịch vụ email" description="Xem trước vẫn hoạt động. Cần cấu hình SMTP ở BE trước khi import và gửi lời mời." style={{ marginBottom: 16 }} />}
      {report.email_backend === "file" && <Alert type="warning" showIcon title="Chế độ kiểm thử: email được lưu cục bộ, chưa gửi đến hộp thư" style={{ marginBottom: 16 }} />}
      {completed && <Alert type="success" showIcon title={`Đã tạo ${report.created} tài khoản chờ kích hoạt`} description="Việc gửi email chạy sau khi import. Đóng cửa sổ và làm mới danh sách để xem trạng thái gửi; có thể gửi lại nếu thất bại. Sinh viên chỉ đăng nhập được sau khi kích hoạt." style={{ marginBottom: 16 }} />}
      <Space wrap style={{ marginBottom: 12 }}><Tag>Tổng: {report.total}</Tag><Tag color="blue">Hợp lệ: {report.valid}</Tag><Tag color="green">Đã tạo: {report.created}</Tag><Tag color="orange">Trùng: {report.duplicate}</Tag><Tag color="red">Lỗi: {report.invalid}</Tag></Space>
      <Table<StudentImportRow> dataSource={report.rows} rowKey="row" size="small" scroll={{ x: 850 }} pagination={{ pageSize: 10, showSizeChanger: false }} columns={[
        { title: "Dòng", dataIndex: "row", width: 60 }, { title: "Mã sinh viên", dataIndex: "student_code" },
        { title: "Họ tên", dataIndex: "full_name" }, { title: "Email", dataIndex: "email" },
        { title: "Kết quả", dataIndex: "status", render: (status: StudentImportRow["status"]) => <Tag color={statuses[status][1]}>{statuses[status][0]}</Tag> },
        { title: "Chi tiết", dataIndex: "messages", render: (messages: string[]) => messages.join(" ") },
      ]} />
    </div>}
  </Drawer>;
}
