"use client";
import React, { useState } from "react";
import {
  Phone,
  Mail,
  MapPin,
  Send,
  Facebook,
  Instagram,
  MessageCircle,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { submitContactForm } from "@/api/contacts";
import { trackGenerateLead } from "@/config/utils/analytics";

const ContactPage = () => {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    subject: "",
    message: "",
  });
  const [status, setStatus] = useState("idle"); // idle, submitting, success, error
  const [errorMsg, setErrorMsg] = useState("");
  const [lastMessageId, setLastMessageId] = useState("");
  const [honeypot, setHoneypot] = useState("");

  const generateMessageId = () => {
    const timestamp = Date.now().toString(36).slice(-4).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `MFQ-${timestamp}${random}`;
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus("submitting");
    setErrorMsg("");

    // Silently ignore spam bots that fill the hidden honeypot field
    if (honeypot.trim()) {
      setStatus("success");
      return;
    }

    const messageId = generateMessageId();
    const submittedData = { ...formData, messageId };

    try {
      const docRef = await submitContactForm(submittedData);
      setLastMessageId(messageId);

      // Fire-and-forget confirmation + admin alert emails (non-blocking)
      fetch("/api/emails/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firestoreDocId: docRef.id,
          website: honeypot,
          ...submittedData,
        }),
      }).catch((emailErr) => {
        console.error("Contact email trigger failed:", emailErr);
      });

      trackGenerateLead({ subject: formData.subject || "Quote Request" });
      setStatus("success");
      setFormData({
        name: "",
        email: "",
        phone: "",
        subject: "",
        message: "",
      });
      // Reset success status after 8 seconds
      setTimeout(() => setStatus("idle"), 8000);
    } catch (error) {
      console.error("Error adding document: ", error);
      setStatus("error");
      setErrorMsg("Something went wrong. Please try again later.");
    }
  };

  return (
    <div className="min-h-screen bg-brand-bg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-32 pb-20">
        {/* Header */}
        <div className="text-center mb-16">
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-brand-text mb-6">
            Get In <span className="text-brand-orange">Touch</span>
          </h1>
          <p className="text-lg md:text-xl text-brand-text/70 max-w-2xl mx-auto">
            Have questions about our eco-friendly packaging? We&apos;re here to help
            24/7
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-12">
          {/* Left Side - Contact Form */}
          <div className="bg-white rounded-3xl shadow-xl p-6 sm:p-10 border border-brand-dark/5">
            <h2 className="text-2xl md:text-3xl font-bold text-brand-dark mb-6">
              Get A Quote
            </h2>

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Hidden honeypot field to silently trap automated spam bots */}
              <div
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: "-9999px",
                  width: "1px",
                  height: "1px",
                  overflow: "hidden",
                }}
              >
                <label htmlFor="contact-website-hp">Website</label>
                <input
                  id="contact-website-hp"
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-brand-text/70 mb-2">
                  Your Name
                </label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  required
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:border-brand-orange transition-colors"
                  placeholder="John Doe"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-brand-text/70 mb-2">
                  Email Address
                </label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:border-brand-orange transition-colors"
                  placeholder="john@example.com"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-brand-text/70 mb-2">
                  Phone Number
                </label>
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:border-brand-orange transition-colors"
                  placeholder="+92 300 1234567"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-brand-text/70 mb-2">
                  Subject
                </label>
                <input
                  type="text"
                  name="subject"
                  value={formData.subject}
                  onChange={handleChange}
                  required
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:border-brand-orange transition-colors"
                  placeholder="How can we help?"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-brand-text/70 mb-2">
                  Message
                </label>
                <textarea
                  name="message"
                  value={formData.message}
                  onChange={handleChange}
                  required
                  rows="5"
                  className="w-full px-4 py-3 border border-brand-dark/10 rounded-xl focus:outline-none focus:border-brand-orange transition-colors resize-none"
                  placeholder="Tell us about your packaging needs..."
                ></textarea>
              </div>

              <button
                type="submit"
                disabled={status === "submitting"}
                className={`w-full flex items-center justify-center space-x-2 px-6 py-4 rounded-xl font-semibold shadow-lg transition-all duration-300 hover:scale-105 ${
                  status === "submitting"
                    ? "bg-brand-text/20 cursor-not-allowed"
                    : "bg-brand-orange text-white hover:shadow-xl hover:bg-brand-orange/90"
                }`}
              >
                {status === "submitting" ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-5 h-5" />
                    <span>Send Message</span>
                  </>
                )}
              </button>

              {status === "success" && (
                <div className="flex items-start space-x-2 text-brand-success bg-brand-success/10 p-4 rounded-xl border border-brand-success/20">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  <span className="font-medium">
                    Message sent successfully!
                    {lastMessageId ? ` Your Message ID is ${lastMessageId}.` : ""}{" "}
                    We&apos;ve sent a confirmation email and will get back to you soon.
                  </span>
                </div>
              )}

              {status === "error" && (
                <div className="flex items-center space-x-2 text-brand-orange bg-brand-orange/10 p-4 rounded-xl border border-brand-orange/20">
                  <AlertCircle className="w-5 h-5" />
                  <span className="font-medium">{errorMsg}</span>
                </div>
              )}
            </form>
          </div>

          {/* Right Side - Contact Info & Map */}
          <div className="space-y-8">
            {/* Contact Cards */}
            <div className="space-y-4">
              {/* Phone */}
              <a
                href="tel:+92 332 2464729"
                className="flex items-center space-x-4 bg-white rounded-2xl p-6 shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-105 border border-brand-dark/5 group"
              >
                <div className="p-3 bg-brand-orange rounded-xl">
                  <Phone className="w-6 h-6 text-white" />
                </div>
                <div>
                  <div className="text-sm text-brand-text/50 font-semibold">
                    Call Us
                  </div>
                  <div className="text-brand-dark font-bold group-hover:text-brand-orange transition-colors break-all">
                    +92 332 2464729
                  </div>
                </div>
              </a>

              {/* Email */}
              <a
                href="mailto:mfpackages0@gmail.com"
                className="flex items-center space-x-4 bg-white rounded-2xl p-6 shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-105 border border-brand-dark/5 group"
              >
                <div className="p-3 bg-brand-orange rounded-xl">
                  <Mail className="w-6 h-6 text-white" />
                </div>
                <div>
                  <div className="text-sm text-brand-text/50 font-semibold">
                    Email Us
                  </div>
                  <div className="text-brand-dark font-bold group-hover:text-brand-orange transition-colors break-all">
                    mfpackages0@gmail.com
                  </div>
                </div>
              </a>
            </div>

            {/* Social Media */}
            <div className="bg-white rounded-2xl p-6 shadow-lg border border-brand-dark/10">
              <h3 className="text-lg font-bold text-brand-dark mb-4">
                Connect With Us
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <a
                  href="https://wa.me/+923322464729"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center space-y-2 p-4 bg-brand-success/10 hover:bg-brand-success/20 rounded-xl transition-all duration-300 hover:scale-105 group"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="32"
                    height="32"
                    fill="currentColor"
                    className="bi bi-whatsapp text-brand-success"
                    viewBox="0 0 16 16"
                  >
                    <path d="M13.601 2.326A7.85 7.85 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.9 7.9 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.9 7.9 0 0 0 13.6 2.326zM7.994 14.521a6.6 6.6 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.56 6.56 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592m3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.73.73 0 0 0-.529.247c-.182.198-.691.677-.691 1.654s.71 1.916.81 2.049c.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232" />
                  </svg>
                  <span className="text-xs font-semibold text-brand-text/70">
                    WhatsApp
                  </span>
                </a>

                <a
                  href="https://www.facebook.com/MFPackages"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center space-y-2 p-4 bg-brand-section hover:bg-brand-orange/10 rounded-xl transition-all duration-300 hover:scale-105 group"
                >
                  <Facebook className="w-8 h-8 text-brand-dark group-hover:text-brand-orange group-hover:scale-110 transition-all" />
                  <span className="text-xs font-semibold text-brand-text/70">
                    Facebook
                  </span>
                </a>

                <a
                  href="https://www.instagram.com/mfpackages/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center space-y-2 p-4 bg-brand-section hover:bg-brand-orange/10 rounded-xl transition-all duration-300 hover:scale-105 group"
                >
                  <Instagram className="w-8 h-8 text-brand-dark group-hover:text-brand-orange group-hover:scale-110 transition-all" />
                  <span className="text-xs font-semibold text-brand-text/70">
                    Instagram
                  </span>
                </a>
              </div>
            </div>

            {/* Map */}
            <div className="bg-white rounded-2xl shadow-lg overflow-hidden border border-brand-dark/10 h-[300px] md:h-[450px]">
              <iframe
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3620.190307190989!2d67.01349307482648!3d24.85734904538311!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3eb33dc112238b31%3A0xc8fad6791a9fde81!2sBrown%20Kraft%20paper%20Stand%20up%20Pouch%20for%20packaging%20of%20Spices%2C%20Salt%2C%20Dates%20and%20Dryfruits%20M.F%20Packages!5e0!3m2!1sen!2s!4v1775773073945!5m2!1sen!2s"
                className="w-full h-full"
                style={{ border: 0 }}
                allowFullScreen=""
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              ></iframe>
            </div>
          </div>
        </div>

        {/* Bottom Banner */}
        <div className="mt-16 bg-brand-dark rounded-3xl p-8 md:p-12 text-center shadow-2xl">
          <h3 className="text-2xl md:text-3xl font-bold text-white mb-4">
            Available 24/7 for Your Convenience
          </h3>
          <p className="text-white/80 text-lg max-w-2xl mx-auto">
            Our team is always ready to assist you with eco-friendly packaging
            solutions
          </p>
        </div>
      </div>
    </div>
  );
};

export default ContactPage;
