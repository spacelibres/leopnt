"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  Compass,
  Globe2,
  House,
  Languages,
  Layers3,
  Menu,
  Network,
  Presentation,
  ScanLine,
} from "lucide-react";
import { languages, locales, useLanguage } from "@/lib/i18n";
import { APP_VERSION, RELEASE_URL } from "@/lib/version";
import { ATLAS_OVERVIEW_EVENT } from "@/lib/orbit-explorer";
import { PalettePicker, themeAsset, useTheme } from "./theme-provider";
import { ToolbarMenu } from "./toolbar-menu";

const routes = [
  {
    href: "/",
    name: ["首页", "Home"],
    title: ["LEOPNT · 低轨卫星机会导航", "LEOPNT · Low Earth Orbit Navigation"],
    icon: House,
  },
  {
    href: "/atlas",
    name: ["星座图谱", "Atlas"],
    title: ["星链轨道图谱", "Starlink Orbit Atlas"],
    icon: Network,
  },
  {
    href: "/console",
    name: ["三维轨道", "3D Orbits"],
    title: ["星座控制台", "Orbit Console"],
    icon: Globe2,
  },
  {
    href: "/opportunities",
    name: ["机会分析", "Opportunities"],
    title: ["机会窗口分析", "Opportunity Window Analysis"],
    icon: ScanLine,
  },
  {
    href: "/guide",
    name: ["导航指南", "Guide"],
    title: ["认识低轨导航", "Guide to LEO Navigation"],
    icon: Compass,
  },
  {
    href: "/technology",
    name: ["应用场景", "Applications"],
    title: ["应用与未来", "Applications and Outlook"],
    icon: Layers3,
  },
  {
    href: "/docs",
    name: ["开发文档", "Docs"],
    title: ["开发者文档", "Developer Documentation"],
    icon: BookOpen,
  },
  {
    href: "/pitch",
    name: ["路演", "Pitch"],
    title: ["LEO-PNT 路演", "LEO-PNT Pitch"],
    icon: Presentation,
  },
] as const;

export function WorkspaceHeader() {
  const pathname = usePathname();
  const { palette } = useTheme();
  const { locale, setLocale, t } = useLanguage();
  const currentLanguage = languages[locale];
  const languageLabel = t('选择语言', 'Choose a language');
  const active = routes.find((route) => route.href === pathname);
  const menuLabel = active ? t(active.name[0], active.name[1]) : t("菜单", "Menu");
  useEffect(() => {
    const title = active
      ? t(active.title[0], active.title[1]) +
        (active.href === "/" ? "" : " | LEOPNT")
      : t("找不到这个页面", "Page not found") + " | LEOPNT";
    const syncTitle = () => {
      if (document.title !== title) document.title = title;
    };
    syncTitle();
    // Next can stream the route's default title after the navigation has committed.
    const metadata = new MutationObserver(syncTitle);
    metadata.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => metadata.disconnect();
  }, [active, t]);
  const links = routes.map(({ href, name, icon: Icon }) => (
    <Link
      key={href}
      href={href}
      prefetch={false}
      className="orbit-nav-button"
      aria-current={href === pathname ? "page" : undefined}
      onNavigate={
        href === "/atlas" && pathname === href
          ? (event) => {
              event.preventDefault();
              window.dispatchEvent(new Event(ATLAS_OVERVIEW_EVENT));
            }
          : undefined
      }
    >
      <Icon aria-hidden="true" />
      <span>{t(name[0], name[1])}</span>
    </Link>
  ));
  return (
    <header className="workspace-header">
      <Link
        className="workspace-brand"
        href="/"
        aria-label={t("LEOPNT 首页", "LEOPNT home")}
        prefetch={false}
      >
        <img
          src={themeAsset(palette.name, "icon-on-dark")}
          width={48}
          height={48}
          alt=""
        />
        <span>
          LEO<b>PNT</b>
          <small>{t("低轨卫星机会导航", "Low Earth Orbit Navigation")}</small>
        </span>
      </Link>
      <div className="workspace-tools" key={pathname}>
        <ToolbarMenu
          className="workspace-navigation"
          label={menuLabel}
          trigger={
            <>
              <Menu aria-hidden="true" />
              <span>{menuLabel}</span>
            </>
          }
        >
          <nav
            className="workspace-route-list"
            aria-label={t("主导航", "Main navigation")}
          >
            {links}
          </nav>
        </ToolbarMenu>
        <ToolbarMenu
          className="workspace-language"
          label={languageLabel}
          closeOnMouseLeave
          trigger={<><Languages aria-hidden="true" /><span lang={currentLanguage.tag}>{currentLanguage.shortName}</span></>}
        >
          <div className="workspace-language-options" role="listbox" aria-label={languageLabel}>
            {locales.map(item => <button key={item} type="button" className="orbit-nav-button"
              role="option" aria-selected={item === locale} onClick={() => setLocale(item)}>
              <span lang={languages[item].tag}>{languages[item].nativeName}</span>
              {item === locale && <Check aria-hidden="true" />}
            </button>)}
          </div>
        </ToolbarMenu>
        <PalettePicker />
      </div>
    </header>
  );
}

export function WorkspaceFooter() {
  const { t } = useLanguage();
  return (
    <footer className="workspace-colophon">
      <div className="workspace-signature">
        <img src="/brand/spacelibre-white.svg" alt="spacelibre" />
        <span>LEOPNT</span>
        <a className="workspace-version" href={RELEASE_URL} target="_blank" rel="noreferrer" title={t(`当前版本 v${APP_VERSION}`, `Current version v${APP_VERSION}`)}>v{APP_VERSION}</a>
      </div>
      <nav aria-label={t("页脚导航", "Footer navigation")}>
        <Link href="/atlas" prefetch={false} className="orbit-nav-button">
          <Network />
          {t("星座图谱", "Atlas")}
        </Link>
        <Link href="/docs" prefetch={false} className="orbit-nav-button">
          <BookOpen />
          {t("开发文档", "Docs")}
        </Link>
        <a
          className="orbit-nav-button"
          href="https://vi.spacelibre.cn/"
          target="_blank"
          rel="noreferrer"
        >
          {t("视觉规范", "Brand guidelines")}
          <ArrowUpRight />
        </a>
      </nav>
    </footer>
  );
}
