import { Github, Linkedin, Twitter } from "lucide-react";
import { Link, useLocation } from "wouter";
import { usePublicProfile } from "@/hooks/use-public-content";

function validHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

export function Footer() {
  const [location] = useLocation();
  const { data: profile } = usePublicProfile();
  const githubHref = validHttpUrl(profile?.socialLinks.github);
  const linkedinHref = validHttpUrl(profile?.socialLinks.linkedin);
  const twitterHref = validHttpUrl(profile?.socialLinks.twitter);
  const ownerName = profile?.name.trim() || "Rahul Gurjar";
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
  const sectionHref = (section: string) =>
    location === "/"
      ? `#${section.toLowerCase()}`
      : `${basePath}/#${section.toLowerCase()}`;
  return (
    <footer className="bg-[#050505] text-white py-16 lg:py-24 px-6 relative z-10 overflow-hidden border-t border-[#292929]">
      <div className="max-w-7xl mx-auto">
        <div className="grid lg:grid-cols-12 gap-12 lg:gap-8 mb-16">
          
          {/* Brand Col */}
          <div className="lg:col-span-5 flex flex-col items-start">
            <div className="flex items-center gap-2 mb-6">
              <span className="w-3 h-3 rounded-full bg-accent" />
              <span className="text-3xl font-black tracking-tighter">RAHUL.</span>
            </div>
            <p className="text-white/70 text-lg font-light max-w-md mb-8">
              Crafting premium digital experiences that merge exceptional design with flawless engineering.
            </p>
            <div className="flex items-center gap-4">
              {githubHref && <a
                href={githubHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-12 h-12 rounded-full border border-white/20 flex items-center justify-center hover:border-[#F15A24] hover:text-[#F15A24] transition-colors"
                data-testid="link-github-footer"
                aria-label="Github"
              >
                <Github className="w-5 h-5" />
              </a>}
              {linkedinHref && <a
                href={linkedinHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-12 h-12 rounded-full border border-white/20 flex items-center justify-center hover:border-[#F15A24] hover:text-[#F15A24] transition-colors"
                data-testid="link-linkedin-footer"
                aria-label="LinkedIn"
              >
                <Linkedin className="w-5 h-5" />
              </a>}
              {twitterHref && <a
                href={twitterHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-12 h-12 rounded-full border border-white/20 flex items-center justify-center hover:border-[#F15A24] hover:text-[#F15A24] transition-colors"
                data-testid="link-twitter-footer"
                aria-label="Twitter"
              >
                <Twitter className="w-5 h-5" />
              </a>}
            </div>
          </div>

          {/* Nav Col */}
          <div className="lg:col-span-2">
            <h3 className="font-bold mb-6 text-white uppercase tracking-widest text-sm">Navigation</h3>
            <ul className="flex flex-col gap-4">
              {["About", "Services", "Portfolio", "Process"].map((item) => (
                <li key={item}>
                  <a
                    href={sectionHref(item)}
                    className="text-white/60 hover:text-[#F15A24] transition-colors font-medium"
                  >
                    {item}
                  </a>
                </li>
              ))}
              <li>
                <Link
                  href="/blog"
                  className="text-white/60 hover:text-[#F15A24] transition-colors font-medium"
                >
                  Blog
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact Col */}
          <div className="lg:col-span-5">
            <h3 className="font-bold mb-6 text-white uppercase tracking-widest text-sm">Ready to start?</h3>
            <div className="flex flex-col gap-4 mb-8">
              <a
                href="mailto:gurjarrahul2345@gmail.com"
                className="text-2xl md:text-3xl font-light hover:text-accent transition-colors block w-fit"
                data-testid="link-email-footer"
              >
                gurjarrahul2345@gmail.com
              </a>
              <a
                href="tel:+919929886660"
                className="text-2xl md:text-3xl font-light hover:text-accent transition-colors block w-fit"
                data-testid="link-phone-footer"
              >
                +91 99298 86660
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 border-t border-white/10 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-white/50 font-light">
          <p>© {new Date().getFullYear()} {ownerName}. All rights reserved.</p>
          <p>Jaipur, India | Available Worldwide</p>
        </div>
      </div>
    </footer>
  );
}