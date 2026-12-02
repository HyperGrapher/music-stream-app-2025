"use client";
import { hardNavigate } from "@/lib/navigate";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { AudioLines, ChevronDown, Copyright, Heart, Info, Keyboard, Library, LogOut, MessageSquare, MoreHorizontal, Scale, Settings, ShieldCheck, Smartphone, Upload, User, Users } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useUser } from "@/hooks/useUser";
import { useDialogs } from "@/store/dialogs";
import { toast } from "sonner";
import { SearchBox } from "@/components/SearchBox";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { MessageBell } from "@/components/messages/MessageBell";
import { cn } from "@/lib/utils";

type User = {
  id: string;
  name?: string | null;
  username?: string | null;
  email?: string | null;
  image?: string | null;
  role?: "USER" | "ADMIN";
};

interface NavbarProps {
  initialUser: User | null;
}

export function Navbar({ initialUser }: NavbarProps) {
  const { user, signOut } = useUser();
  const pathname = usePathname();
  // The landing page has its own focal search (HeroSearch); a second box in the navbar would compete with it.
  const showSearch = pathname !== "/";

  // Use initial user data for first render, then use store data after hydration
  const displayUser = user || initialUser;
  const role = displayUser?.role;

  const handleSignOut = async () => {
    await signOut();
    toast.success("Signed out successfully");
    // Server components (navbar, pages) must see the signed-out state.
    hardNavigate("/");
  };

  return (
    <nav aria-label="Main" className="flex items-center justify-between border-b border-line bg-zinc-950 px-3 py-2.5 text-paper sm:px-4">
      {/* Left section - Logo and navigation */}
      <div className="flex items-center gap-4 lg:gap-6">
        <Link
          href={displayUser ? "/discover" : "/"}
          className="group/logo flex items-center gap-2 rounded-pad outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ember-400"
          aria-label="Music Stream home"
        >
          <div className="h-8 w-8 text-ember-500 transition-transform duration-[var(--dur-base)] ease-spring motion-safe:group-hover/logo:scale-110">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M4.75 18.25a.75.75 0 0 1-.75-.75V7.5a.75.75 0 0 1 1.5 0v10a.75.75 0 0 1-.75.75ZM7.25 17a.75.75 0 0 1-.75-.75V8.75a.75.75 0 0 1 1.5 0v7.5a.75.75 0 0 1-.75.75ZM9.75 17a.75.75 0 0 1-.75-.75v-7.5a.75.75 0 0 1 1.5 0v7.5a.75.75 0 0 1-.75.75ZM12.25 17a.75.75 0 0 1-.75-.75v-7.5a.75.75 0 0 1 1.5 0v7.5a.75.75 0 0 1-.75.75ZM14.75 17a.75.75 0 0 1-.75-.75V8.75a.75.75 0 0 1 1.5 0v7.5a.75.75 0 0 1-.75.75ZM17.25 17a.75.75 0 0 1-.75-.75V8.75a.75.75 0 0 1 1.5 0v7.5a.75.75 0 0 1-.75.75ZM19.75 18.25a.75.75 0 0 1-.75-.75V7.5a.75.75 0 0 1 1.5 0v10a.75.75 0 0 1-.75.75Z" />
            </svg>
          </div>
          <span className="display hidden text-xl tracking-wide text-paper uppercase xl:inline">Music Stream</span>
        </Link>
        <ul className="flex items-center gap-1">
          {/* Signed in, Home *is* Discover (`/` redirects there), so there is one link; visitors get both. */}
          <NavLink href={displayUser ? "/discover" : "/"} active={displayUser ? pathname === "/discover" : pathname === "/"}>
            Home
          </NavLink>
          {!displayUser && (
            <NavLink href="/discover" active={pathname === "/discover"}>
              Discover
            </NavLink>
          )}
          <NavLink href="/charts" active={pathname.startsWith("/charts")}>
            Charts
          </NavLink>
          {displayUser && (
            <NavLink href="/feed" active={pathname.startsWith("/feed")}>
              Feed
            </NavLink>
          )}
          {displayUser && (
            <NavLink href="/you/library" active={pathname.startsWith("/you")}>
              Library
            </NavLink>
          )}
        </ul>
      </div>

      {/* Center section - Search */}
      <div className="mx-6 hidden max-w-md flex-1 md:flex">
        {showSearch && <SearchBox />}
      </div>

      {/* Right section - Actions */}
      <div className="flex items-center gap-3">
        <Button asChild size="sm" className="hidden sm:inline-flex">
          <Link href="/upload" aria-label="Upload" className="max-lg:w-9 max-lg:px-0">
            <Upload aria-hidden />
            <span className="hidden lg:inline">Upload</span>
          </Link>
        </Button>

        {displayUser ? (
          <>
            <NotificationBell />
            <MessageBell />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="group gap-0.5 rounded-full p-1 hover:bg-zinc-800 data-[state=open]:bg-zinc-800" aria-label="Account menu">
                  <Avatar className="h-8 w-8 ring-2 ring-transparent transition group-hover:ring-ember-500 group-data-[state=open]:ring-ember-500">
                    <AvatarImage src={displayUser.image || ""} />
                    <AvatarFallback>
                      {displayUser.name?.charAt(0) || "U"}
                    </AvatarFallback>
                  </Avatar>
                  <ChevronDown className="ml-1 h-4 w-4 text-zinc-400" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <div className="flex items-center gap-3 px-2.5 pt-1.5 pb-2.5">
                  <Avatar className="h-10 w-10">
                    <AvatarImage src={displayUser.image || ""} />
                    <AvatarFallback>{displayUser.name?.charAt(0) || "U"}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{displayUser.name ?? "Your account"}</p>
                    {displayUser.username ? <p className="truncate text-xs text-zinc-400">@{displayUser.username}</p> : null}
                  </div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild><Link href={displayUser.username ? `/${displayUser.username}` : "/profile"}><User /> Profile</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/you/likes"><Heart /> Likes</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/you/following"><Users /> Following</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/you/library"><Library /> Library</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/messages"><MessageSquare /> Messages</Link></DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild><Link href="/studio/tracks"><AudioLines /> Studio</Link></DropdownMenuItem>
                {role === "ADMIN" && (
                  <DropdownMenuItem asChild><Link href="/admin"><ShieldCheck /> Admin</Link></DropdownMenuItem>
                )}
                <DropdownMenuItem asChild><Link href="/settings/profile"><Settings /> Settings</Link></DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => void handleSignOut()}><LogOut /> Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

          </>
        ) : (
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" className="text-sm">
              <Link href="/signin">Sign in</Link>
            </Button>
            <Button variant="primary" asChild className="text-sm">
              <Link href="/signup">Sign up</Link>
            </Button>
          </div>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="rounded-full p-2 hover:bg-zinc-800 data-[state=open]:bg-zinc-800"
              aria-label="More"
            >
              <MoreHorizontal className="h-5 w-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>Music Stream</DropdownMenuLabel>
            <DropdownMenuItem><Info /> About us</DropdownMenuItem>
            <DropdownMenuItem><Scale /> Legal</DropdownMenuItem>
            <DropdownMenuItem><Copyright /> Copyright</DropdownMenuItem>
            <DropdownMenuItem><Smartphone /> Mobile app</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => useDialogs.getState().setShortcutsOpen(true)}><Keyboard /> Keyboard shortcuts</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </nav>
  );
}

/** A top-level nav link: paper-dim at rest, paper on hover, and an ember bar under the current section. */
function NavLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <li className="hidden md:block">
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative block rounded-pad px-3 py-2 font-medium transition-colors duration-[var(--dur-fast)] outline-none hover:text-paper focus-visible:outline-2 focus-visible:outline-ember-400",
          "after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:origin-left after:rounded-full after:bg-ember-500 after:transition-transform after:duration-[var(--dur-base)] after:ease-out-expo",
          active ? "text-paper after:scale-x-100" : "text-paper-dim after:scale-x-0 hover:after:scale-x-50",
        )}
      >
        {children}
      </Link>
    </li>
  );
}
