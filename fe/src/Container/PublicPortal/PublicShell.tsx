"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { App, Button, ConfigProvider, Drawer, Dropdown } from "antd";
import { ArrowUpOutlined, BookOutlined, DownOutlined, EnvironmentOutlined, GlobalOutlined, LoginOutlined, LogoutOutlined, MailOutlined, MenuOutlined, UserOutlined } from "@ant-design/icons";
import { PortalAuthProvider, usePortalAuth } from "@/context/PortalAuthContext";
import { BookmarkProvider } from "@/context/BookmarkContext";
import { portalLinks } from "./content";
import styles from "./PublicPortal.module.scss";

export function DauBrand({ footer = false }: { footer?: boolean }) {
  return <Link href="/" className={`${styles.brand} ${footer ? styles.footerBrand : ""}`} aria-label="DAU — Cổng văn bản và quy định, về trang chủ">
    <span className={styles.logo}><Image src="/images/dau/logo.png" alt="" width={49} height={54} /></span>
    <span><small>TRƯỜNG ĐẠI HỌC KIẾN TRÚC ĐÀ NẴNG</small><strong>Cổng văn bản & quy định</strong><em>DANANG ARCHITECTURE UNIVERSITY</em></span>
  </Link>;
}

function Header() {
  const path = usePathname();
  const { user, signOut } = usePortalAuth();
  const { message } = App.useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  async function logout() {
    try { await signOut(); window.location.assign("/"); }
    catch { message.error("Chưa thể đăng xuất. Vui lòng thử lại."); }
  }
  const navigation = (mobile = false) => <nav aria-label={mobile ? "Điều hướng trên điện thoại" : "Điều hướng chính"} className={mobile ? styles.mobileNav : styles.navigation}>
    {portalLinks.map(link => <Link key={link.href} href={link.href} aria-current={path === link.href ? "page" : undefined} onClick={() => setMenuOpen(false)}>{link.label}</Link>)}
    {mobile && user && <Link href="/tai-lieu-da-luu" onClick={() => setMenuOpen(false)}>Tài liệu đã lưu</Link>}
  </nav>;
  return <header className={styles.header}>
    <div className={styles.utility}><div className={styles.container}>
      <span><BookOutlined /> Đồng hành cùng hành trình học tập tại DAU</span>
      <div><a href="https://dau.edu.vn/" target="_blank" rel="noopener noreferrer"><GlobalOutlined /> Website DAU</a><span className={styles.utilityDivider} /><Link href="/login">Dành cho cán bộ <span aria-hidden="true">↗</span></Link></div>
    </div></div>
    <div className={`${styles.container} ${styles.headerMain}`}>
      <DauBrand />{navigation()}
      <div className={styles.headerActions}>
        {user ? <Dropdown menu={{ items: [
          { key: "profile", label: <Link href="/tai-khoan">Thông tin tài khoản</Link>, icon: <UserOutlined /> },
          { key: "bookmarks", label: <Link href="/tai-lieu-da-luu">Tài liệu đã lưu</Link>, icon: <BookOutlined /> },
          { key: "signout", label: "Đăng xuất", icon: <LogoutOutlined />, onClick: logout },
        ] }} trigger={["click"]}>
          <Button className={styles.accountButton} icon={<UserOutlined />} aria-label={`Tài khoản ${user.full_name}`}><span className={styles.accountName}>{user.full_name}</span><DownOutlined /></Button>
        </Dropdown> : <Link className={styles.loginLink} href="/dang-nhap" aria-label="Đăng nhập sinh viên"><UserOutlined /><span>Đăng nhập</span><span aria-hidden="true">↗</span></Link>}
        <Button className={styles.menuButton} type="text" aria-label="Mở menu" icon={<MenuOutlined />} onClick={() => setMenuOpen(true)} />
      </div>
    </div>
    <Drawer title="Cổng văn bản DAU" placement="right" open={menuOpen} onClose={() => setMenuOpen(false)} size={320} styles={{ wrapper: { maxWidth: "100vw" } }}>
      {navigation(true)}<Button block type="primary" href="/tra-cuu" icon={<LoginOutlined />}>Tra cứu văn bản</Button>
    </Drawer>
  </header>;
}

function Footer() {
  return <footer className={styles.footer} id="chan-trang">
    <div className={`${styles.container} ${styles.footerGrid}`}>
      <div><DauBrand footer /><p>Thông tin rõ ràng, kết nối dễ dàng.<br />Đồng hành cùng sinh viên trong suốt hành trình học tập.</p></div>
      <div><h3>Khám phá</h3>{portalLinks.slice(1, 4).map(link => <Link href={link.href} key={link.href}>{link.label}</Link>)}<Link href="/bieu-mau">Biểu mẫu sinh viên</Link></div>
      <div><h3>Kết nối với DAU</h3><a href="https://dau.edu.vn/" target="_blank" rel="noopener noreferrer">Website Nhà trường ↗</a><Link href="/lien-he">Thông tin liên hệ</Link><Link href="/login">Đăng nhập quản trị</Link></div>
      <div><h3>Trường Đại học Kiến trúc Đà Nẵng</h3><p><EnvironmentOutlined /> 566 Núi Thành, phường Hòa Cường,<br />thành phố Đà Nẵng</p><a href="mailto:infor@dau.edu.vn"><MailOutlined /> infor@dau.edu.vn</a></div>
    </div>
    <div className={`${styles.container} ${styles.footerBottom}`}><span>© {new Date().getFullYear()} DAU · Cổng văn bản và quy định</span><span>Tri thức hôm nay. Vững bước ngày mai.</span><a href="#dau-trang" aria-label="Về đầu trang"><ArrowUpOutlined /></a></div>
  </footer>;
}

export default function PublicShell({ children }: { children: React.ReactNode }) {
  return <ConfigProvider theme={{ token: { colorPrimary: "#214c87", colorText: "#182d4d", borderRadius: 10, controlHeight: 44 } }}>
    <PortalAuthProvider><BookmarkProvider><div className={styles.shell} id="dau-trang">
      <a className={styles.skipLink} href="#noi-dung">Chuyển đến nội dung chính</a>
      <Header />{children}<Footer />
    </div></BookmarkProvider></PortalAuthProvider>
  </ConfigProvider>;
}
