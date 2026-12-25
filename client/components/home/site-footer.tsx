import { FooterLight } from "./footer-light";
import Link from "next/link";
import { OpenBookLogo } from "@/features/auth";
import { GithubIcon } from "./brand-icons";
import { DOCS_URL, GITHUB_URL } from "./links";

interface FooterLink {
  label: string;
  href?: string;
  external?: boolean;
  soon?: boolean;
}

const FOOTER_COLUMNS: { heading: string; links: FooterLink[] }[] = [
  {
    heading: "Platform",
    links: [
      { label: "Dashboard", href: "/dashboard" },
      { label: "Notebooks", href: "/dashboard" },
      { label: "Sources", href: "#sources" },
      { label: "Studio", href: "#studio" },
      { label: "Memory", href: "/settings/memory" },
    ],
  },
  {
    heading: "Use cases",
    links: [
      { label: "Grounded chat", href: "#chat" },
      { label: "Study artifacts", href: "#studio" },
      { label: "Debate podcasts", href: "#podcast" },
      { label: "Reports", soon: true },
    ],
  },
  {
    heading: "Resources",
    links: [
      { label: "Docs", href: DOCS_URL, external: true },
      { label: "Pricing", href: "/pricing" },
      { label: "Integrations", href: "/settings/integrations" },
      { label: "Billing & plan", href: "/settings/billing" },
      { label: "FAQ", href: "#faq" },
      { label: "API reference", soon: true },
    ],
  },
  {
    heading: "Company",
    links: [
      { label: "About OpenBook", href: DOCS_URL, external: true },
      { label: "GitHub", href: GITHUB_URL, external: true },
    ],
  },
];

function FooterItem({ link }: { link: FooterLink }) {
  const className =
    "text-[13.5px] text-[#e4dbcf] transition-colors hover:text-white";

  if (link.soon || !link.href) {
    return (
      <span className="inline-flex items-center gap-2 text-[13.5px] flex-wrap text-[#b7afa4]">
        {link.label}
        <span className="rounded-full border border-white/20 px-1.5 py-px text-[10px] tracking-wide text-[#b7afa4]">
          Soon
        </span>
      </span>
    );
  }

  if (link.external) {
    return (
      <a
        href={link.href}
        target="_blank"
        rel="noreferrer noopener"
        className={className}
      >
        {link.label}
      </a>
    );
  }

  return (
    <Link href={link.href} className={className}>
      {link.label}
    </Link>
  );
}

export function SiteFooter() {
  return (
    <footer className="px-3 pt-3 pb-3 sm:px-6">
      <div className="mx-auto w-full max-w-[1290px] overflow-hidden rounded-[32px] bg-[#101012] text-[#f6efe7]">
        <div className="mx-auto max-w-[1120px] px-6 pt-14 sm:px-12 sm:pt-20">
          <Link href="/" className="inline-flex [&_svg]:invert dark:[&_svg]:invert-0" aria-label="OpenBook home">
            <OpenBookLogo size={32} showText={false} />
          </Link>

          <p className="mt-6 mb-12 max-w-[28rem] font-serif text-3xl leading-[1.12] tracking-tight sm:mb-16 sm:text-4xl">
            OpenBook.{" "}
            <span className="text-[#aba399]">The research notebook that talks back.</span>
          </p>

          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-4">
            {FOOTER_COLUMNS.map((column) => (
              <div key={column.heading}>
                <p className="text-xs text-[#aba399]">{column.heading}</p>
                <ul className="mt-4 flex flex-col gap-2.5">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      <FooterItem link={link} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <FooterLight />

        <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-4 px-6 pb-7 sm:px-12">
          <p className="text-[13px] text-[#b7afa4]">
            &copy; {new Date().getFullYear()} OpenBook
          </p>

          <div className="flex items-center gap-4">
            <a
              href={DOCS_URL}
              target="_blank"
              rel="noreferrer noopener"
              className="text-[13px] text-[#b7afa4] transition-colors hover:text-white"
            >
              Docs
            </a>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer noopener"
              aria-label="OpenBook on GitHub"
              className="text-[#b7afa4] transition-colors hover:text-white"
            >
              <GithubIcon />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
