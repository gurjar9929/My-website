import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { motion, AnimatePresence, useScroll } from "framer-motion";
import { Moon, Sun, Menu, X } from "lucide-react";
import { useTheme } from "@/components/theme-provider";

export function Navbar() {
  const { theme, setTheme } = useTheme();
  const [location] = useLocation();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { scrollY } = useScroll();

  useEffect(() => {
    return scrollY.onChange((latest) => {
      setIsScrolled(latest > 50);
    });
  }, [scrollY]);

  const toggleTheme = () => setTheme(theme === "dark" ? "light" : "dark");
  
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const navLinks = [
    { label: "About", href: "#about" },
    { label: "Services", href: "#services" },
    { label: "Portfolio", href: "#portfolio" },
    { label: "Process", href: "#process" },
  ];
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
  const sectionHref = (href: string) =>
    location === "/" ? href : `${basePath}/${href}`;

  return (
    <>
      <motion.header
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
          isScrolled ? "pt-4 px-4" : "p-6"
        }`}
      >
        <div
          className={`mx-auto flex items-center justify-between transition-all duration-500 ${
            isScrolled
              ? "max-w-5xl bg-background/70 backdrop-blur-xl border border-white/10 shadow-2xl rounded-full px-6 py-3"
              : "max-w-7xl w-full transparent px-0"
          }`}
        >
          {/* Logo */}
          {location === "/" ? (
            <button
              onClick={scrollToTop}
              className="flex items-center gap-2 group outline-none"
              data-testid="link-home"
            >
              <span className="w-3 h-3 rounded-full bg-primary group-hover:scale-125 transition-transform" />
              <span className="text-2xl font-black tracking-tighter">RAHUL.</span>
            </button>
          ) : (
            <Link
              href="/"
              className="flex items-center gap-2 group outline-none"
              data-testid="link-home"
            >
              <span className="w-3 h-3 rounded-full bg-primary group-hover:scale-125 transition-transform" />
              <span className="text-2xl font-black tracking-tighter">RAHUL.</span>
            </Link>
          )}

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-2">
            {navLinks.map((link) => (
              <a
                key={link.label}
                href={sectionHref(link.href)}
                className="text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-full px-4 py-2 transition-all"
                data-testid={`link-${link.label.toLowerCase()}`}
              >
                {link.label}
              </a>
            ))}
            <Link
              href="/blog"
              className="text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-full px-4 py-2 transition-all"
              data-testid="link-blog"
            >
              Blog
            </Link>
          </nav>

          {/* Desktop Right */}
          <div className="hidden md:flex items-center gap-3">
            <button
              onClick={toggleTheme}
              className="w-10 h-10 rounded-full bg-muted/50 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
              data-testid="button-theme-toggle"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <a
              href={sectionHref("#contact")}
              className="bg-primary text-primary-foreground text-sm font-medium rounded-full px-6 py-2.5 hover:bg-[#C9471C] transition-colors shadow-lg shadow-[rgba(241,90,36,0.12)]"
              data-testid="link-hire-me"
            >
              Hire Me
            </a>
          </div>

          {/* Mobile Toggle */}
          <div className="md:hidden flex items-center gap-3">
            <button
              onClick={toggleTheme}
              className="w-10 h-10 rounded-full bg-muted/50 flex items-center justify-center text-muted-foreground"
              data-testid="button-theme-toggle-mobile"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="bg-primary text-primary-foreground rounded-full w-10 h-10 flex items-center justify-center"
              data-testid="button-mobile-menu"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </motion.header>

      {/* Mobile Menu Overlay */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] p-4 flex items-center justify-center"
          >
            <div 
              className="absolute inset-0 bg-background/80 backdrop-blur-sm" 
              onClick={() => setMobileMenuOpen(false)}
            />
            
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="w-full max-w-sm glass-card bg-background/90 backdrop-blur-2xl border border-white/10 rounded-3xl p-6 relative z-10"
            >
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="absolute top-6 right-6 w-10 h-10 rounded-full bg-muted/50 flex items-center justify-center text-muted-foreground hover:text-foreground"
                data-testid="button-close-menu"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2 mb-10">
                <span className="w-3 h-3 rounded-full bg-primary" />
                <span className="text-2xl font-black tracking-tighter">RAHUL.</span>
              </div>

              <nav className="flex flex-col gap-2">
                {[...navLinks, { label: "Contact", href: "#contact" }].map((link) => (
                  <a
                    key={link.label}
                    href={sectionHref(link.href)}
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-2xl font-bold p-4 hover:bg-muted/50 rounded-2xl transition-colors"
                  >
                    {link.label}
                  </a>
                ))}
                <Link
                  href="/blog"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-2xl font-bold p-4 hover:bg-muted/50 rounded-2xl transition-colors"
                  data-testid="link-blog-mobile"
                >
                  Blog
                </Link>
              </nav>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}