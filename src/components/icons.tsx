// Thin-stroke icon set (1.25px), drawn to match the Elysium design boards.
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 16, children, ...rest }: P & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const SearchIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <circle cx="7" cy="7" r="5" />
    <path d="M10.5 10.5L15 15" />
  </Svg>
);
export const MenuIcon = (p: P) => (
  <Svg viewBox="0 0 20 20" size={20} {...p}>
    <path d="M2 7h16M2 13h16" />
  </Svg>
);
export const CloseIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M3 3l10 10M13 3L3 13" />
  </Svg>
);
export const ArrowRight = (p: P) => (
  <Svg viewBox="0 0 16 16" size={14} {...p}>
    <path d="M2 8h12M10 4l4 4-4 4" />
  </Svg>
);
export const ArrowLeft = (p: P) => (
  <Svg viewBox="0 0 16 16" size={14} {...p}>
    <path d="M14 8H2M6 4L2 8l4 4" />
  </Svg>
);
export const ChevronDown = (p: P) => (
  <Svg viewBox="0 0 12 12" size={10} {...p}>
    <path d="M2 4l4 4 4-4" />
  </Svg>
);
export const ChevronRight = (p: P) => (
  <Svg viewBox="0 0 12 12" size={10} {...p}>
    <path d="M4 2l4 4-4 4" />
  </Svg>
);
export const ChevronLeft = (p: P) => (
  <Svg viewBox="0 0 12 12" size={10} {...p}>
    <path d="M8 2L4 6l4 4" />
  </Svg>
);
export const HeartIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <Svg viewBox="0 0 18 18" size={18} fill={filled ? 'currentColor' : 'none'} {...p}>
    <path d="M9 15.5S2 11.3 2 6.6A3.6 3.6 0 0 1 9 5a3.6 3.6 0 0 1 7 1.6c0 4.7-7 8.9-7 8.9z" />
  </Svg>
);
export const BagIcon = (p: P) => (
  <Svg viewBox="0 0 20 20" size={20} {...p}>
    <path d="M4.5 6.5h11l-.9 10.2a1 1 0 0 1-1 .9H6.4a1 1 0 0 1-1-.9z" />
    <path d="M7.2 8.5V5.8a2.8 2.8 0 0 1 5.6 0v2.7" />
  </Svg>
);
export const UserIcon = (p: P) => (
  <Svg viewBox="0 0 20 20" size={20} {...p}>
    <circle cx="10" cy="6.8" r="3.3" />
    <path d="M3.5 17.5c.8-3.3 3.4-5.2 6.5-5.2s5.7 1.9 6.5 5.2" />
  </Svg>
);
export const PlusIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" size={14} {...p}>
    <path d="M8 2v12M2 8h12" />
  </Svg>
);
export const MinusIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" size={14} {...p}>
    <path d="M2 8h12" />
  </Svg>
);
export const CheckIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" size={14} {...p}>
    <path d="M2.5 8.5l3.5 3.5 7.5-8" />
  </Svg>
);
export const TruckIcon = (p: P) => (
  <Svg viewBox="0 0 22 22" size={22} {...p}>
    <path d="M2 6h11v9H2zM13 9h4l3 3v3h-7" />
    <circle cx="6" cy="16.5" r="1.5" />
    <circle cx="16" cy="16.5" r="1.5" />
  </Svg>
);
export const ReturnIcon = (p: P) => (
  <Svg viewBox="0 0 22 22" size={22} {...p}>
    <path d="M5 8h10a4 4 0 0 1 0 8H8" />
    <path d="M8 4L4 8l4 4" />
  </Svg>
);
export const ChatIcon = (p: P) => (
  <Svg viewBox="0 0 22 22" size={22} {...p}>
    <path d="M3 4h16v11H9l-4 3v-3H3z" />
  </Svg>
);
export const LockIcon = (p: P) => (
  <Svg viewBox="0 0 22 22" size={22} {...p}>
    <path d="M4 10h14v9H4z" />
    <path d="M7 10V7a4 4 0 0 1 8 0v3" />
  </Svg>
);
export const RulerIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M1.5 5.5h13v5h-13z" />
    <path d="M4.5 5.5v2M7.5 5.5v3M10.5 5.5v2" />
  </Svg>
);
export const UploadIcon = (p: P) => (
  <Svg viewBox="0 0 20 20" size={20} {...p}>
    <path d="M10 13V3M6 7l4-4 4 4M3 13v4h14v-4" />
  </Svg>
);
export const BellIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M4 11V7a4 4 0 0 1 8 0v4l1.5 1.5h-11zM6.5 14.5h3" />
  </Svg>
);
export const PinIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M8 15s5-4.6 5-8.5A5 5 0 0 0 3 6.5C3 10.4 8 15 8 15z" />
    <circle cx="8" cy="6.5" r="1.75" />
  </Svg>
);
export const GiftIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M2 6h12v3H2zM3 9h10v5.5H3zM8 6v8.5M8 6S6.5 2 4.8 3.2C3.5 4.2 5 6 8 6zm0 0s1.5-4 3.2-2.8C12.5 4.2 11 6 8 6z" />
  </Svg>
);
export const MailIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M1.5 3.5h13v9h-13z" />
    <path d="M1.5 3.5L8 9l6.5-5.5" />
  </Svg>
);
export const PhoneIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M3 1.5h3l1.2 3.4-1.8 1.2a8.5 8.5 0 0 0 4.5 4.5l1.2-1.8 3.4 1.2v3c0 .6-.4 1-1 1A13 13 0 0 1 2 2.5c0-.6.4-1 1-1z" />
  </Svg>
);
export const DownloadIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M8 2v9M4.5 7.5L8 11l3.5-3.5M2 14h12" />
  </Svg>
);
export const ExternalIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" size={12} {...p}>
    <path d="M9 2.5h4.5V7M13.5 2.5L7 9M11.5 9.5v4h-9v-9h4" />
  </Svg>
);
export const TrashIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4" />
  </Svg>
);
export const DragIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M6 3.5h.01M10 3.5h.01M6 8h.01M10 8h.01M6 12.5h.01M10 12.5h.01" strokeWidth={2.25} strokeLinecap="round" />
  </Svg>
);
export const FilterIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M1.5 4h13M4 8h8M6.5 12h3" />
  </Svg>
);
export const GridIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M2 2h5v5H2zM9 2h5v5H9zM2 9h5v5H2zM9 9h5v5H9z" />
  </Svg>
);
export const ListIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M2 3.5h12M2 8h12M2 12.5h12" />
  </Svg>
);
export const LogoutIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M6 2.5H2.5v11H6M10.5 5L13.5 8l-3 3M13.5 8H6" />
  </Svg>
);

// Admin navigation icons
export const DashboardIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M2 2h5v6H2zM9 2h5v3H9zM9 7h5v7H9zM2 10h5v4H2z" />
  </Svg>
);
export const OrdersIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M3 2h10v12H3zM5.5 5h5M5.5 8h5M5.5 11h3" />
  </Svg>
);
export const ProductsIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M5.5 2L2 4.5 3.5 7 5 6.2V14h6V6.2l1.5.8L14 4.5 10.5 2C10 3.2 9 4 8 4s-2-.8-2.5-2z" />
  </Svg>
);
export const InventoryIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M2 5l6-3 6 3v7l-6 3-6-3zM2 5l6 3 6-3M8 8v7" />
  </Svg>
);
export const CustomersIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <circle cx="6" cy="5.5" r="2.5" />
    <path d="M1.5 14c0-2.5 2-4.5 4.5-4.5s4.5 2 4.5 4.5M11 3.2a2.5 2.5 0 0 1 0 4.6M12.5 9.8c1.2.6 2 2 2 4.2" />
  </Svg>
);
export const ReviewsIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M2 2.5h12v9H7l-3 2.5v-2.5H2z" />
    <path d="M5 6.5h1.5M7.25 6.5h1.5M9.5 6.5H11" />
  </Svg>
);
export const DiscountIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M2 2h6l6 6-6 6-6-6z" />
    <circle cx="5.25" cy="5.25" r="1" />
  </Svg>
);
export const SettingsIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M2 4h7M12 4h2M2 8h2M7 8h7M2 12h9M14 12h0" />
    <path d="M9 2.5v3M4 6.5v3M11 10.5v3" />
  </Svg>
);
export const CourierIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M1.5 4h8.5v7.5H1.5zM10 6.5h2.8L14.5 9v2.5H10" />
    <circle cx="4.5" cy="12.25" r="1.25" />
    <circle cx="12" cy="12.25" r="1.25" />
  </Svg>
);
export const ShieldIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M8 1.75l5.25 2v4c0 3.2-2.2 5.4-5.25 6.5C4.95 13.15 2.75 10.95 2.75 7.75v-4z" />
    <path d="M5.75 8l1.6 1.6L10.5 6.4" />
  </Svg>
);
export const RefreshIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2v3.5H10" />
  </Svg>
);
export const CopyIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M5.5 5.5h8v8h-8zM10.5 5.5v-3h-8v8h3" />
  </Svg>
);
export const StorefrontIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M2 6.5V14h12V6.5M1.5 2h13l.5 3a2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0z" />
    <path d="M6.5 14v-4h3v4" />
  </Svg>
);
export const AnalyticsIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M2 14h12M3.5 11.5V8M7 11.5V4.5M10.5 11.5V7M14 11.5V2.5" />
  </Svg>
);
export const TasksIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M2.5 3.5l1.2 1.2 2-2.2M2.5 8l1.2 1.2 2-2.2M2.5 12.5l1.2 1.2 2-2.2M8 4h6M8 8.5h6M8 13h6" />
  </Svg>
);
export const SupplierIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M1.5 4h8v7.5h-8zM9.5 6.5h3l2 2.5v2.5h-5" />
    <circle cx="4.5" cy="12.5" r="1.25" />
    <circle cx="11.5" cy="12.5" r="1.25" />
  </Svg>
);
export const PurchaseIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M3 1.5h7l3 3v10H3zM10 1.5v3h3M5.5 8h5M5.5 11h3" />
  </Svg>
);
export const WhatsAppIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M2.2 13.8l.8-2.9A6 6 0 1 1 5.2 13z" />
    <path d="M6 5.5c0 2.5 2 4.5 4.5 4.5l.8-1.2-1.4-.7-.6.6c-.8-.3-1.5-1-1.8-1.8l.6-.6-.7-1.4z" />
  </Svg>
);
export const PrinterIcon = (p: P) => (
  <Svg viewBox="0 0 16 16" {...p}>
    <path d="M4.5 6V1.5h7V6M4.5 12H2.5V6.5h11V12h-2" />
    <path d="M4.5 9.5h7v5h-7z" />
  </Svg>
);
