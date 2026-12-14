import { motion } from "framer-motion";
import { PenTool, Code2, Layout, Settings, ArrowRight } from "lucide-react";
import { usePublicContent } from "@/hooks/use-public-content";

function getServiceIcon(name: string | null) {
  switch (name) {
    case "PenTool":
      return PenTool;
    case "Layout":
      return Layout;
    case "Settings":
      return Settings;
    default:
      return Code2;
  }
}

const staticServices = [
  {
    icon: PenTool,
    title: "Design & UX",
    items: ["Business Website Design", "Landing Page Design", "UI/UX Design", "Website Redesign"],
  },
  {
    icon: Code2,
    title: "Development",
    items: ["Frontend Development", "Figma to HTML/React", "Responsive Development", "WordPress & Elementor"],
  },
  {
    icon: Layout,
    title: "Industry Specific",
    items: ["Portfolio Websites", "Real Estate Websites", "Restaurant Websites", "School & Education"],
  },
  {
    icon: Settings,
    title: "Optimization",
    items: ["Speed Optimization", "Basic SEO Optimization", "Website Maintenance", "Cross-Browser Testing"],
  },
];

export function Services() {
  const liveContent = usePublicContent("services");
  const services =
    liveContent.status === "ready"
      ? liveContent.items.map((service) => ({
          ...service,
          icon: getServiceIcon(service.icon),
          items: service.features,
        }))
      : staticServices;

  return (
    <section id="services" className="py-24 lg:py-32 px-6 relative z-10 bg-muted/30">
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ y: 30, opacity: 0 }}
          whileInView={{ y: 0, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="text-center max-w-2xl mx-auto mb-16 lg:mb-24"
        >
          <h3 className="text-sm uppercase tracking-widest font-medium text-primary mb-4">What I Do</h3>
          <h2 className="text-4xl md:text-5xl font-black tracking-tighter leading-tight mb-6">
            Services that scale <br className="hidden md:block" /> with your ambition.
          </h2>
        </motion.div>

        <div className="grid md:grid-cols-2 gap-8">
          {services.map((service, idx) => (
            <motion.div
              key={service.title}
              initial={{ y: 30, opacity: 0 }}
              whileInView={{ y: 0, opacity: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: idx * 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="glass-card rounded-[2rem] p-8 lg:p-10 group hover:border-primary/30 transition-all relative overflow-hidden flex flex-col"
            >
              {/* Watermark */}
              <service.icon className="w-48 h-48 absolute -top-8 -right-8 opacity-5 group-hover:opacity-10 group-hover:scale-110 transition-all duration-500 rotate-12" />
              
              <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors flex items-center justify-center mb-8 relative z-10">
                <service.icon className="w-7 h-7" />
              </div>
              
              <h3 className="text-2xl font-bold tracking-tight mb-6 relative z-10">{service.title}</h3>
              
              <ul className="flex flex-col gap-4 relative z-10 flex-grow">
                {service.items.map((item) => (
                  <li key={item}>
                    <a
                      href="#contact"
                      className="group/link flex items-center gap-3 text-muted-foreground hover:text-primary transition-colors py-1 font-medium"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-primary/50 group-hover/link:bg-primary transition-colors" />
                      {item}
                      <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center -translate-x-4 opacity-0 group-hover/link:translate-x-0 group-hover/link:opacity-100 transition-all ml-auto">
                        <ArrowRight className="w-3 h-3" />
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>
        {services.length === 0 && liveContent.status === "ready" && (
          <div className="glass-card rounded-3xl p-10 text-center text-muted-foreground">
            Active services will appear here soon.
          </div>
        )}
        {liveContent.status === "loading" && (
          <p aria-live="polite" className="sr-only">
            Loading active services.
          </p>
        )}
        {liveContent.status === "error" && (
          <p className="mt-6 text-center text-sm text-muted-foreground" role="status">
            Live services are temporarily unavailable; showing the existing service highlights.
          </p>
        )}
      </div>
    </section>
  );
}