"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Button, Collapse, Drawer, Tag } from "antd";
import { ArrowRightOutlined, AuditOutlined, BookOutlined, BulbOutlined, CheckCircleOutlined, CompassOutlined, FileTextOutlined, FolderOpenOutlined, GlobalOutlined, LockOutlined, MailOutlined, ReadOutlined, SafetyCertificateOutlined, SearchOutlined, TeamOutlined, WalletOutlined } from "@ant-design/icons";
import { usePortalAuth } from "@/context/PortalAuthContext";
import { categories, faqItems, type PortalCategory } from "./content";
import styles from "./PublicPortal.module.scss";

const icons = { book: BookOutlined, team: TeamOutlined, wallet: WalletOutlined, certificate: AuditOutlined, bulb: BulbOutlined, file: FileTextOutlined };

export function LookupAccess({ compact = false }: { compact?: boolean }) {
  const { user } = usePortalAuth();
  return <div className={compact ? styles.lookupCompact : styles.lookupAccess}>
    <span className={styles.lookupIcon}><SearchOutlined /></span>
    <div><strong>Không gian tra cứu văn bản</strong><p>{user ? `Xin chào, ${user.full_name}. Tìm và tải các văn bản đã công bố.` : "Đăng nhập bằng tài khoản được cấp để truy cập."}</p></div>
    <Button type="primary" href="/tra-cuu" icon={user ? <ArrowRightOutlined /> : <LockOutlined />} iconPlacement="end">{user ? "Đến không gian tra cứu" : "Đăng nhập để tra cứu"}</Button>
  </div>;
}

export function CategoryGrid() {
  const [selected, setSelected] = useState<PortalCategory | null>(null);
  return <><div className={styles.categoryGrid}>
    {categories.map(category => {
      const Icon = icons[category.icon];
      return <button type="button" key={category.id} className={styles.categoryCard} onClick={() => setSelected(category)} aria-label={`Tìm hiểu ${category.label}`}>
        <div className={styles.categoryTop}><span className={`${styles.categoryIcon} ${styles[category.color]}`}><Icon /></span><span className={styles.cardArrow}><ArrowRightOutlined /></span></div>
        <span className={styles.cardTag}>{category.tag}</span><h3>{category.label}</h3><p>{category.description}</p><span className={styles.cardLink}>Tìm hiểu danh mục <ArrowRightOutlined /></span>
      </button>;
    })}
  </div><Drawer open={selected !== null} onClose={() => setSelected(null)} title={selected?.label} size={480} styles={{ wrapper: { maxWidth: "100vw" } }}>
    {selected && <div className={styles.categoryDetail}><Tag color="blue">Định hướng nội dung</Tag><p>{selected.description}</p><h3>Các chủ đề trong danh mục</h3><ul>{selected.topics.map(topic => <li key={topic}><CheckCircleOutlined />{topic}</li>)}</ul><div className={styles.infoNote}><LockOutlined /><p>Đăng nhập để tìm theo tên, ký hiệu hoặc nội dung văn bản đã công bố, kết hợp loại văn bản, đơn vị ban hành và năm học.</p></div><Button type="primary" block href={selected.id === "bieu-mau" ? "/bieu-mau" : "/tra-cuu"}>{selected.id === "bieu-mau" ? "Tra cứu biểu mẫu" : "Đến không gian tra cứu"}</Button><Button block href="/huong-dan" style={{ marginTop: 12 }}>Xem hướng dẫn sử dụng</Button></div>}
  </Drawer></>;
}

export function QuickGuide() {
  const steps = [
    { number: "01", icon: <CompassOutlined />, title: "Làm quen với cổng thông tin", text: "Khám phá các nhóm văn bản và xem hướng dẫn phù hợp với nhu cầu của bạn.", href: "/danh-muc", link: "Khám phá danh mục" },
    { number: "02", icon: <SafetyCertificateOutlined />, title: "Đăng nhập tài khoản", text: "Sử dụng tài khoản được cấp để chuẩn bị truy cập không gian tra cứu dành cho sinh viên.", href: "/dang-nhap", link: "Đăng nhập sinh viên" },
    { number: "03", icon: <MailOutlined />, title: "Kết nối khi cần hỗ trợ", text: "Liên hệ cán bộ phụ trách khi cần xác nhận thông tin, tài khoản hoặc thủ tục.", href: "/lien-he", link: "Thông tin liên hệ" },
  ];
  return <div className={styles.guideGrid}>{steps.map(step => <article key={step.number}><div className={styles.stepTop}><span>{step.number}</span>{step.icon}</div><h3>{step.title}</h3><p>{step.text}</p><Link href={step.href}>{step.link} <ArrowRightOutlined /></Link></article>)}</div>;
}

export function FAQ() { return <Collapse className={styles.faq} ghost accordion expandIconPlacement="end" items={faqItems} />; }

export function SupportBanner() {
  return <section className={styles.support}><div><span className={styles.supportIcon}><MailOutlined /></span><div><span className={styles.eyebrow}>LUÔN CÓ SỰ ĐỒNG HÀNH</span><h2>Bạn cần thêm hướng dẫn?</h2><p>Tìm thông tin liên hệ và kênh hỗ trợ của Nhà trường.</p></div></div><Link href="/lien-he">Kết nối với DAU <ArrowRightOutlined /></Link></section>;
}

export default function PublicHome() {
  return <main id="noi-dung">
    <section className={styles.hero}>
      <div className={styles.heroBackdrop} aria-hidden="true" />
      <div className={`${styles.container} ${styles.heroInner}`}>
        <div className={styles.heroCopy}><span className={styles.welcome}><span /> CHÀO MỪNG ĐẾN VỚI CỔNG VĂN BẢN DAU</span><h1>Hiểu rõ quy định.<br /><span>Vững bước tại DAU.</span></h1><p>Một điểm đến để tìm hiểu văn bản, quy định và những thông tin cần thiết cho hành trình học tập của bạn.</p><div className={styles.heroActions}><Link className={styles.goldButton} href="#danh-muc">Khám phá danh mục <ArrowRightOutlined /></Link><Link href="/huong-dan">Hướng dẫn sử dụng <ArrowRightOutlined /></Link></div><div className={styles.heroNote}><SafetyCertificateOutlined /> Thông tin rõ ràng <span /> Kết nối dễ dàng</div></div>
        <div className={styles.heroVisual}><div className={styles.photoFrame}><Image src="/images/dau/campus.png" alt="Sinh viên tốt nghiệp trước khuôn viên Trường Đại học Kiến trúc Đà Nẵng" fill sizes="(max-width: 860px) 92vw, 42vw" priority /><div className={styles.photoCaption}><span>DAU</span><div><strong>Nơi khởi đầu những hành trình</strong><small>Đại học Kiến trúc Đà Nẵng</small></div></div></div><span className={styles.photoLabel}>DANANG ARCHITECTURE UNIVERSITY <span>↗</span></span></div>
      </div>
    </section>
    <div className={styles.container}>
      <section className={styles.quickPanel} aria-label="Truy cập nhanh"><div className={styles.quickLinks}><span className={styles.smallLabel}>TRUY CẬP NHANH</span><div><Link href="/danh-muc"><FolderOpenOutlined /> Danh mục</Link><Link href="/huong-dan"><ReadOutlined /> Hướng dẫn</Link><Link href="/lien-he"><MailOutlined /> Hỗ trợ</Link></div></div><LookupAccess compact /></section>
      <section className={styles.section} id="danh-muc"><div className={styles.sectionHeading}><div><span className={styles.eyebrow}>THÔNG TIN CHO HÀNH TRÌNH CỦA BẠN</span><h2>Khám phá theo danh mục</h2><p>Bắt đầu từ chủ đề bạn đang quan tâm.</p></div><Link href="/danh-muc">Xem các danh mục <ArrowRightOutlined /></Link></div><CategoryGrid /></section>
    </div>
    <section className={styles.guideSection}><div className={styles.container}><div className={styles.sectionHeading}><div><span className={styles.eyebrow}>DÀNH CHO BẠN LẦN ĐẦU GHÉ THĂM</span><h2>Bắt đầu thật dễ dàng</h2></div><span className={styles.sectionAside}>Một vài chỉ dẫn nhỏ, một hành trình thuận lợi hơn.</span></div><QuickGuide /></div></section>
    <div className={styles.container}><section className={`${styles.section} ${styles.faqSection}`}><div><span className={styles.eyebrow}>GIẢI ĐÁP NHANH</span><h2>Những điều<br />bạn cần biết</h2><p>Tìm câu trả lời trước khi bắt đầu<br />sử dụng cổng thông tin.</p><Link href="/huong-dan">Xem hướng dẫn đầy đủ <ArrowRightOutlined /></Link></div><FAQ /></section><SupportBanner /></div>
    <section className={styles.schoolStrip}><div className={styles.container}><GlobalOutlined /><div><strong>Khám phá thêm về Đại học Kiến trúc Đà Nẵng</strong><span>Thông tin chính thức về Nhà trường, đào tạo và môi trường học tập.</span></div><a href="https://dau.edu.vn/" target="_blank" rel="noopener noreferrer">Website DAU <ArrowRightOutlined /></a></div></section>
  </main>;
}
