import { motion } from "framer-motion";
import useEmblaCarousel from "embla-carousel-react";
import { useCallback } from "react";
import { Quote, Star, ChevronLeft, ChevronRight } from "lucide-react";
import { usePublicContent } from "@/hooks/use-public-content";
import { resolveTestimonials } from "@/lib/testimonial-display";

export function Testimonials() {
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true, align: "start" });
  const liveContent = usePublicContent("testimonials");
  const items = liveContent.status === "ready" ? liveContent.items : [];
  const testimonials = resolveTestimonials(items, []);

  const scrollPrev = useCallback(() => {
    if (emblaApi) emblaApi.scrollPrev();
  }, [emblaApi]);

  const scrollNext = useCallback(() => {
    if (emblaApi) emblaApi.scrollNext();
  }, [emblaApi]);
  if (liveContent.status === "ready" && testimonials.length === 0) {
    return null;
  }

  return (
    <section id="testimonials" className="py-24 lg:py-32 px-6 relative z-10 bg-muted/30">
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ y: 30, opacity: 0 }}
          whileInView={{ y: 0, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="text-center max-w-2xl mx-auto mb-16"
        >
          <h3 className="text-sm uppercase tracking-widest font-medium text-primary mb-4">Client Feedback</h3>
          <h2 className="text-4xl md:text-5xl font-black tracking-tighter">Hear from those who've trusted me</h2>
        </motion.div>
        {liveContent.status === "error" && (
          <div className="glass-card rounded-3xl p-10 text-center" role="alert">
            <p className="text-muted-foreground">
              Testimonials are temporarily unavailable.
            </p>
            <button
              className="mt-4 rounded-full bg-primary px-5 py-2 text-primary-foreground"
              onClick={liveContent.retry}
              type="button"
            >
              Retry
            </button>
          </div>
        )}
        {liveContent.status === "loading" && (
          <p aria-live="polite" className="text-center text-muted-foreground">
            Loading testimonials…
          </p>
        )}

        {liveContent.status === "ready" && (
        <div className="relative pt-[10px] pb-[10px] pl-[0px] pr-[0px] mt-[0px] mb-[0px]">
          <div className="overflow-hidden" ref={emblaRef}>
            <div className="flex md:gap-8 pl-[0px] pr-[0px] pt-[30px] pb-[30px] gap-[32px]">
              {testimonials.map((t) => (
                <div key={t.id} className="flex-[0_0_100%] md:flex-[0_0_calc(50%-1rem)] min-w-0 pl-[10px] pr-[10px]">
                  <div className="glass-card p-8 md:p-10 rounded-[2rem] h-full flex flex-col group hover:border-primary/30 transition-colors relative ml-[15px] mr-[15px] mt-[0px] mb-[0px] pl-[40px] pr-[90px]">
                    <Quote className="absolute top-8 right-8 w-16 h-16 text-primary/10 group-hover:text-primary/20 transition-colors rotate-180" />
                    
                    <div className="flex gap-1 mb-6">
                      {Array.from({ length: t.rating }, (_, index) => index + 1).map(star => (
                        <Star key={star} className="w-5 h-5 fill-primary text-primary" />
                      ))}
                    </div>
                    
                    <p className="text-lg md:text-xl font-light leading-relaxed mb-10 flex-grow relative z-10">
                      "{t.quote}"
                    </p>
                    
                    <div className="flex items-center gap-4 mt-auto">
                      {t.imageUrl ? (
                        <img
                          alt={t.imageAlt}
                          className="w-12 h-12 rounded-full object-cover"
                          src={t.imageUrl}
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-lg">
                          {t.initials}
                        </div>
                      )}
                      <div>
                        <div className="font-bold">{t.name}</div>
                        {t.role && (
                          <div className="text-sm text-muted-foreground">{t.role}</div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-center gap-4 mt-[20px]">
            <button 
              onClick={scrollPrev}
              className="w-12 h-12 rounded-full border border-border glass-card flex items-center justify-center hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all"
              aria-label="Previous testimonial"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button 
              onClick={scrollNext}
              className="w-12 h-12 rounded-full border border-border glass-card flex items-center justify-center hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all"
              aria-label="Next testimonial"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
        )}
      </div>
    </section>
  );
}