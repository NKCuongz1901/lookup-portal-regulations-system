"use client";
import { useCallback, useState } from "react";
import { Alert, App, Avatar, Badge, Button, Descriptions, Drawer, Empty, Input, Popconfirm, Space, Table, Tabs, Tag } from "antd";
import { EyeOutlined, MailOutlined, ReloadOutlined, SearchOutlined, TeamOutlined, UploadOutlined } from "@ant-design/icons";
import { getUsers, resendActivation } from "@/apis/userApis";
import { useAuth } from "@/context/AuthContext";
import StudentImport from "./StudentImport";
import useResource from "@/hooks/useResource";
import type { CurrentUser } from "@/interface/Auth/Auth.interface";
import { initials } from "@/ultis/format";
import styles from "@/Components/DataPanel/DataPanel.module.scss";

type UserRoleTab = "STUDENT" | "STAFF";

const roleNames = { ADMIN: "Quản trị viên", STAFF: "Nhân viên", STUDENT: "Sinh viên" };
const tabLabels: Record<UserRoleTab, string> = {
  STUDENT: "Sinh viên",
  STAFF: "Nhân viên",
};
const mailLabels = { pending: "Chờ gửi email", sent: "Đã gửi email", failed: "Gửi email thất bại", local: "Email lưu cục bộ (test)" };

export default function Users() {
  const currentUser = useAuth();
  const isAdmin = currentUser.roles.includes("ADMIN");
  const { message } = App.useApp();
  const [importOpen, setImportOpen] = useState(false);
  const [resendingId, setResendingId] = useState<number | null>(null);
  const [role, setRole] = useState<UserRoleTab>("STUDENT");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<CurrentUser | null>(null);

  const loader = useCallback(
    (signal: AbortSignal) =>
      getUsers(
        { page, itemsPerPage: pageSize, search: search || undefined, role },
        signal,
      ),
    [page, pageSize, search, role],
  );
  const { data, loading, error, reload } = useResource(loader);
  async function resend(user: CurrentUser) {
    setResendingId(user.id);
    try { const result = await resendActivation(user.id); message.success(result.message); reload(); }
    catch (reason) { message.error((reason as { response?: { data?: { message?: string } } }).response?.data?.message || "Chưa thể gửi lại email."); }
    finally { setResendingId(null); }
  }

  return (
    <>
      <section className={styles.panel}>
        <div className={styles.heading}>
          <div className={styles.headingText}>
            <span className={styles.headingIcon}>
              <TeamOutlined />
            </span>
            <div>
              <h2>
                Danh sách người dùng <span>{data?.meta?.total ?? "—"}</span>
              </h2>
              <p>Tài khoản được cấp quyền trong hệ thống</p>
            </div>
          </div>
          <Space wrap><Button icon={<ReloadOutlined />} onClick={reload} loading={loading}>
            Làm mới
          </Button>{isAdmin && role === "STUDENT" && <Button type="primary" icon={<UploadOutlined />} onClick={() => setImportOpen(true)}>Import sinh viên</Button>}</Space>
        </div>

        <Tabs
          activeKey={role}
          onChange={(key) => {
            setRole(key as UserRoleTab);
            setPage(1);
            setSelected(null);
          }}
          items={[
            { key: "STUDENT", label: tabLabels.STUDENT },
            { key: "STAFF", label: tabLabels.STAFF },
          ]}
        />

        <div className={styles.toolbar}>
          <Input.Search
            aria-label="Tìm người dùng"
            placeholder={
              role === "STUDENT"
                ? "Tìm theo họ tên, email hoặc mã sinh viên…"
                : "Tìm theo họ tên hoặc email…"
            }
            allowClear
            prefix={<SearchOutlined />}
            onSearch={(value) => {
              setSearch(value.trim());
              setPage(1);
            }}
            className={styles.search}
          />
          <span className={styles.toolbarNote}>
            Đang xem: {tabLabels[role]}
          </span>
        </div>

        {error && (
          <Alert
            type="error"
            showIcon
            title={error}
            className={styles.error}
            action={<Button onClick={reload}>Thử lại</Button>}
          />
        )}

        <Table<CurrentUser>
          dataSource={data?.data || []}
          loading={loading}
          rowKey="id"
          scroll={{ x: 760 }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  search
                    ? "Không tìm thấy người dùng phù hợp"
                    : `Chưa có ${tabLabels[role].toLowerCase()}`
                }
              />
            ),
          }}
          pagination={{
            current: page,
            pageSize,
            total: data?.meta?.total || 0,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50],
            showTotal: (total) =>
              `${total} ${tabLabels[role].toLowerCase()}`,
            onChange: (next, size) => {
              setPage(size === pageSize ? next : 1);
              setPageSize(size);
            },
          }}
          columns={[
            {
              title: "NGƯỜI DÙNG",
              dataIndex: "full_name",
              render: (_, user) => (
                <button
                  className={styles.userName}
                  onClick={() => setSelected(user)}
                >
                  <Avatar className={styles.avatar} size={37}>
                    {initials(user.full_name)}
                  </Avatar>
                  <span>
                    <b>{user.full_name}</b>
                    <small>ID: {user.id}</small>
                  </span>
                </button>
              ),
            },
            {
              title: "EMAIL",
              dataIndex: "email",
              render: (email) => (
                <span className={styles.secondary}>{email}</span>
              ),
            },
            ...(role === "STUDENT"
              ? [
                  {
                    title: "MÃ SV",
                    dataIndex: "student_code" as const,
                    render: (code: string | null) => (
                      <span className={styles.secondary}>
                        {code || "—"}
                      </span>
                    ),
                  },
                ]
              : []),
            {
              title: "VAI TRÒ",
              dataIndex: "roles",
              render: (roles: CurrentUser["roles"]) =>
                roles.map((r) => (
                  <Tag
                    key={r}
                    variant="filled"
                    color={
                      r === "ADMIN" ? "blue" : r === "STAFF" ? "cyan" : "default"
                    }
                  >
                    {roleNames[r]}
                  </Tag>
                )),
            },
            {
              title: "TRẠNG THÁI",
              dataIndex: "is_active",
              render: (active: boolean, user) => (
                <Space orientation="vertical" size={2}><Badge
                  status={user.activation_pending ? "warning" : active ? "success" : "default"}
                  text={
                    <span className={styles.secondary}>
                      {user.activation_pending ? "Chờ kích hoạt" : active ? "Hoạt động" : "Đã vô hiệu hóa"}
                    </span>
                  }
                />{user.activation_pending && user.invitation_status && <small>{mailLabels[user.invitation_status]}</small>}</Space>
              ),
            },
            {
              title: "",
              key: "action",
              width: 110,
              render: (_: unknown, user: CurrentUser) => (
                <Space><Button
                  type="text"
                  icon={<EyeOutlined />}
                  aria-label={`Xem ${user.full_name}`}
                  onClick={() => setSelected(user)}
                />{isAdmin && user.activation_pending && <Popconfirm title="Gửi lại email kích hoạt?" description="Liên kết cũ sẽ hết hiệu lực. Sinh viên cần sử dụng email mới nhất." onConfirm={() => resend(user)} okText="Gửi lại" cancelText="Hủy"><Button type="text" icon={<MailOutlined />} aria-label={`Gửi lại kích hoạt cho ${user.full_name}`} loading={resendingId === user.id} disabled={resendingId !== null && resendingId !== user.id} /></Popconfirm>}</Space>
              ),
            },
          ]}
        />
      </section>

      <Drawer
        title="Thông tin người dùng"
        open={!!selected}
        onClose={() => setSelected(null)}
        size={460}
      >
        {selected && (
          <>
            <div className={styles.detailIdentity}>
              <Avatar size={60} className={styles.avatar}>
                {initials(selected.full_name)}
              </Avatar>
              <h2>{selected.full_name}</h2>
              <p>{selected.email}</p>
            </div>
            <Descriptions
              column={1}
              layout="vertical"
              items={[
                {
                  key: "role",
                  label: "Vai trò",
                  children: selected.roles
                    .map((r) => roleNames[r])
                    .join(", "),
                },
                {
                  key: "student",
                  label: "Mã sinh viên (do nhà trường cấp)",
                  children: selected.student_code || "Không áp dụng",
                },
                {
                  key: "active",
                  label: "Trạng thái",
                  children: selected.activation_pending ? "Chờ sinh viên xác minh email và đặt mật khẩu" : selected.is_active
                    ? "Đang hoạt động"
                    : "Đã vô hiệu hóa",
                },
                ...(selected.activation_pending ? [{ key: "invitation", label: "Email kích hoạt", children: selected.invitation_status ? mailLabels[selected.invitation_status] : "Chưa gửi" },
                  { key: "expires", label: "Hạn kích hoạt", children: selected.invitation_expires_at ? new Date(selected.invitation_expires_at).toLocaleString("vi-VN") : "—" }] : []),
              ]}
            />
          </>
        )}
      </Drawer>
      {importOpen && <StudentImport open onClose={() => setImportOpen(false)} onImported={reload} />}
    </>
  );
}
