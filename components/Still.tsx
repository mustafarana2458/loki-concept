"use client";
import dynamic from "next/dynamic";
export const Still = dynamic(() => import("./StillCanvas"), { ssr: false });
