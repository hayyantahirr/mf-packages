import FAQs from "@/component/FAQs";
import Hero from "@/component/home/Hero";
import Partnership from "@/component/home/Partnership";
import Sec0 from "@/component/home/Sec0";
import Sec1 from "@/component/home/Sec1";
import Sec2 from "@/component/home/Sec2";
import Sec3 from "@/component/home/Sec3";
import Sec4 from "@/component/home/Sec4";
import Sec5 from "@/component/home/Sec5";
import React from "react";

export const metadata = {
  alternates: {
    canonical: "/",
  },
};

const page = () => {
  return (
    <>
      <Hero />
      <Sec0/>
      {/* Our printing  */}
      <Sec5/>
      {/* Partner & Distributor */}
      <Partnership />
      {/* Our Process */}
      <Sec2 />
      {/* Our Certifications */}
      <Sec3/>
      {/* Our Top Clients */}
      <Sec1 />
      {/* Team */}
      <Sec4/>
      {/* FAQs */}
      <FAQs/>
    </>
  );
};

export default page;
