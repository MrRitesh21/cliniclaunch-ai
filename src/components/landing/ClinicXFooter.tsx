import React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { motion, type Variants } from "motion/react";
import { Link } from "@tanstack/react-router";

const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.04,
    },
  },
};

const riseItem: Variants = {
  hidden: { opacity: 0, y: 18, filter: "blur(4px)" },
  visible: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { type: "spring", duration: 0.6, bounce: 0 },
  },
};

const giantTextVariant: Variants = {
  hidden: { opacity: 0, y: 28, filter: "blur(8px)" },
  visible: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { type: "spring", duration: 0.8, bounce: 0 },
  },
};

export interface Footer21Props {
  brandName?: string;
  socialLinks?: { label: string; href: string }[];
  leftLinks?: { label: string; href: string }[];
  rightLinks?: { label: string; href: string }[];
  description?: string;
  buttonText?: string;
  buttonLink?: string;
  copyright?: string;
}

function SmartLink({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  const isInternal = href.startsWith("/");

  if (isInternal) {
    return (
      <Link to={href} className={className}>
        {children}
      </Link>
    );
  }

  return (
    <a
      href={href}
      target={href.startsWith("http") ? "_blank" : undefined}
      rel={href.startsWith("http") ? "noopener noreferrer" : undefined}
      className={className}
    >
      {children}
    </a>
  );
}

export function ClinicXFooter({
  brandName = "ClinicX",
  socialLinks = [
    {
      label: "WHATSAPP SUPPORT",
      href: "https://wa.me/919889663776?text=Hi%20ClinicX%2C%20I%20am%20interested%20in%20a%20walkthrough",
    },
    { label: "LINKEDIN", href: "https://linkedin.com/company/clinicx" },
    { label: "TWITTER / X", href: "https://x.com/clinicx_in" },
    { label: "YOUTUBE DEMO", href: "https://youtube.com/@clinicx" },
  ],
  leftLinks = [
    { label: "PLATFORM MODULES", href: "/features" },
    { label: "HOW IT WORKS", href: "/how-it-works" },
    { label: "TRANSPARENT PRICING", href: "/pricing" },
    { label: "DESKTOP & MOBILE APPS", href: "/download" },
  ],
  rightLinks = [
    { label: "DOCTOR SIGN IN", href: "/login" },
    { label: "BOOK ONBOARDING CALL", href: "/contact" },
    { label: "DPDP PRIVACY POLICY", href: "/privacy" },
    { label: "TERMS OF SERVICE", href: "/terms" },
  ],
  description = "Equipping modern Indian clinics with automated 24/7 WhatsApp OPD bookings, live queue display on TV, digital Rx, and branded clinic websites — 0% patient commissions.",
  buttonText = "Start 14-Day Free Trial",
  buttonLink = "/signup",
  copyright = `© ${new Date().getFullYear()} ClinicX. Practice Operating System for Independent Clinicians · Mumbai Data Residency`,
}: Footer21Props) {
  return (
    <motion.footer
      variants={staggerContainer}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.15 }}
      className="relative w-full bg-[#fbfbfd] dark:bg-[#070d18] text-neutral-800 dark:text-neutral-200 font-sans overflow-hidden transition-colors duration-300 border-t border-neutral-200/80 dark:border-neutral-800"
    >
      {/* Main Content Container */}
      <div className="mx-auto max-w-[1440px] w-full flex">
        {/* Left Hash Band */}
        <div className="hidden md:block w-5 shrink-0 bg-[repeating-linear-gradient(-45deg,transparent,transparent_6px,#e5e7eb_6px,#e5e7eb_7px)] dark:bg-[repeating-linear-gradient(-45deg,transparent,transparent_6px,#1e293b_6px,#1e293b_7px)]" />

        {/* Central Content */}
        <div className="flex-1 flex flex-col bg-[#fbfbfd] dark:bg-[#070d18]">
          {/* Top Border */}
          <div className="w-full border-t border-neutral-200 dark:border-neutral-800" />

          {/* Social Links (Flush to edges of central content) */}
          <motion.div
            variants={staggerContainer}
            className="grid grid-cols-2 md:grid-cols-4 border-b border-neutral-200 dark:border-neutral-800"
          >
            {socialLinks.map((link, idx) => (
              <motion.div key={idx} variants={riseItem} className="contents">
                <SmartLink
                  href={link.href}
                  className="flex items-center justify-center gap-2 py-6 md:py-8 border-b md:border-b-0 border-r border-neutral-200 dark:border-neutral-800 last:border-r-0 max-md:[&:nth-child(2n)]:border-r-0 max-md:[&:nth-last-child(-n+2)]:border-b-0 text-[11px] md:text-[12px] tracking-widest uppercase font-semibold text-neutral-500 dark:text-neutral-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  <span>{link.label}</span>
                  <HugeiconsIcon icon={ArrowUpRight01Icon} size={14} className="shrink-0" />
                </SmartLink>
              </motion.div>
            ))}
          </motion.div>

          {/* Middle Section (With padding) */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-4 py-14 md:py-20 border-b border-neutral-200 dark:border-neutral-800 items-center px-4 md:px-8 lg:px-12">
            {/* Left Links */}
            <motion.div
              variants={riseItem}
              className="md:col-span-3 flex justify-center md:justify-start"
            >
              <div className="flex flex-col gap-5 text-center md:text-left">
                {leftLinks.map((link, idx) => (
                  <SmartLink
                    key={idx}
                    href={link.href}
                    className="text-[12px] md:text-[13px] tracking-wider uppercase font-medium text-neutral-600 dark:text-neutral-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                  >
                    {link.label}
                  </SmartLink>
                ))}
              </div>
            </motion.div>

            {/* Center Content */}
            <motion.div
              variants={riseItem}
              className="md:col-span-6 flex flex-col items-center text-center gap-6 md:gap-7"
            >
              {/* Badge */}
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 text-xs font-semibold tracking-wide">
                <span className="size-1.5 rounded-full bg-blue-500 animate-pulse" />
                All-In-One Indian Clinic Operating System
              </div>

              <p className="text-[15px] md:text-[17px] text-balance text-neutral-700 dark:text-neutral-300 leading-relaxed max-w-lg font-normal">
                {description}
              </p>

              <div className="flex flex-col sm:flex-row items-center gap-3">
                <SmartLink
                  href={buttonLink}
                  className="px-8 py-3.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-700 hover:to-indigo-700 text-white transition-all text-[14px] md:text-[15px] font-semibold tracking-wide shadow-md hover:shadow-xl rounded-xl inline-flex items-center gap-2 cursor-pointer transform hover:-translate-y-0.5"
                >
                  <span>{buttonText}</span>
                  <HugeiconsIcon icon={ArrowUpRight01Icon} size={15} />
                </SmartLink>

                <SmartLink
                  href="/contact"
                  className="px-6 py-3.5 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 transition-all text-[14px] font-medium tracking-wide rounded-xl inline-flex items-center gap-1.5"
                >
                  <span>Book Demo</span>
                </SmartLink>
              </div>

              <div className="flex items-center gap-4 text-[11px] text-neutral-500 dark:text-neutral-400 font-mono">
                <span>✓ 14-Day Free Trial</span>
                <span>✓ Zero Setup Fees</span>
                <span>✓ 100% Indian Data Residency</span>
              </div>
            </motion.div>

            {/* Right Links */}
            <motion.div
              variants={riseItem}
              className="md:col-span-3 flex justify-center md:justify-end"
            >
              <div className="flex flex-col gap-5 text-center md:text-right">
                {rightLinks.map((link, idx) => (
                  <SmartLink
                    key={idx}
                    href={link.href}
                    className="text-[12px] md:text-[13px] tracking-wider uppercase font-medium text-neutral-600 dark:text-neutral-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                  >
                    {link.label}
                  </SmartLink>
                ))}
              </div>
            </motion.div>
          </div>

          {/* Bottom Section (With padding) */}
          <div className="flex flex-col items-center justify-center pt-8 md:pt-10 pb-8 gap-6 md:gap-8 px-4 md:px-8 lg:px-12">
            {/* Giant Text with Box Pattern */}
            <motion.div
              variants={giantTextVariant}
              className="w-full max-w-[860px] flex justify-center overflow-hidden"
            >
              <svg
                className="w-full h-auto select-none max-h-[140px]"
                viewBox={`0 0 ${Math.max(brandName.length * 80, 480)} 110`}
                preserveAspectRatio="xMidYMid meet"
                aria-label={brandName}
              >
                <defs>
                  <pattern
                    id="clinicx-box-pattern"
                    x="0"
                    y="0"
                    width="16"
                    height="16"
                    patternUnits="userSpaceOnUse"
                  >
                    {/* Row 1: Royal Blue & Deep Navy & Cobalt */}
                    <rect x="0" y="0" width="4" height="4" fill="#2563eb" />
                    <rect x="4" y="0" width="4" height="4" fill="#1d4ed8" />
                    <rect x="8" y="0" width="4" height="4" fill="#3b82f6" />
                    <rect x="12" y="0" width="4" height="4" fill="#1e40af" />
                    {/* Row 2: Electric Cyan & Sky Blue */}
                    <rect x="0" y="4" width="4" height="4" fill="#1d4ed8" />
                    <rect x="4" y="4" width="4" height="4" fill="#60a5fa" />
                    <rect x="8" y="4" width="4" height="4" fill="#2563eb" />
                    <rect x="12" y="4" width="4" height="4" fill="#0284c7" />
                    {/* Row 3: Indigo & Azure */}
                    <rect x="0" y="8" width="4" height="4" fill="#1e40af" />
                    <rect x="4" y="8" width="4" height="4" fill="#2563eb" />
                    <rect x="8" y="8" width="4" height="4" fill="#1d4ed8" />
                    <rect x="12" y="8" width="4" height="4" fill="#60a5fa" />
                    {/* Row 4: Bright Accent Blue */}
                    <rect x="0" y="12" width="4" height="4" fill="#3b82f6" />
                    <rect x="4" y="12" width="4" height="4" fill="#1e40af" />
                    <rect x="8" y="12" width="4" height="4" fill="#2563eb" />
                    <rect x="12" y="12" width="4" height="4" fill="#0ea5e9" />
                  </pattern>
                </defs>
                <text
                  x="50%"
                  y="96"
                  dominantBaseline="alphabetic"
                  textAnchor="middle"
                  fill="url(#clinicx-box-pattern)"
                  className="font-black tracking-tight"
                  fontSize="116"
                  style={{
                    fontFamily:
                      "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
                    letterSpacing: "-0.04em",
                  }}
                >
                  {brandName}
                </text>
              </svg>
            </motion.div>

            {/* Copyright & Compliance */}
            <motion.div
              variants={riseItem}
              className="flex flex-col sm:flex-row items-center justify-between w-full max-w-5xl gap-3 pt-4 border-t border-neutral-200/60 dark:border-neutral-800/60 text-[11px] md:text-[12px] text-neutral-500 dark:text-neutral-400"
            >
              <div className="text-center sm:text-left">{copyright}</div>
              <div className="flex items-center gap-4 font-mono text-[11px]">
                <SmartLink href="/privacy" className="hover:text-foreground transition-colors">
                  Privacy
                </SmartLink>
                <span>·</span>
                <SmartLink href="/terms" className="hover:text-foreground transition-colors">
                  Terms
                </SmartLink>
                <span>·</span>
                <SmartLink href="/refund-policy" className="hover:text-foreground transition-colors">
                  Refunds
                </SmartLink>
                <span>·</span>
                <SmartLink href="/login" className="hover:text-foreground transition-colors">
                  Doctor Login
                </SmartLink>
              </div>
            </motion.div>
          </div>
        </div>
        {/* End of Central Content */}

        {/* Right Hash Band */}
        <div className="hidden md:block w-5 shrink-0 bg-[repeating-linear-gradient(-45deg,transparent,transparent_6px,#e5e7eb_6px,#e5e7eb_7px)] dark:bg-[repeating-linear-gradient(-45deg,transparent,transparent_6px,#1e293b_6px,#1e293b_7px)]" />
      </div>
      {/* End of Main 1440px Container */}
    </motion.footer>
  );
}

export default ClinicXFooter;
