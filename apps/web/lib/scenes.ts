import type { Inspection } from "./api";

export const samples = [
  {
    key: "lena",
    name: "Lena River Delta",
    place: "Siberia, Russia",
    sensor: "Terra · ASTER",
    date: "16 Jul 2005",
    article: "lena-river-delta-russia-7343",
    credit: "NASA/GSFC/MITI/ERSDAC/JAROS and the U.S./Japan ASTER Science Team",
    alt: "Branching river channels and lakes across a green tundra delta",
  },
  {
    key: "exuma",
    name: "Great Exuma",
    place: "The Bahamas",
    sensor: "ISS · Photography",
    date: "15 Jul 2015",
    article: "great-exuma-island-bahamas-86651",
    credit: "ISS Crew Earth Observations, NASA Johnson Space Center · ISS044-E-18893",
    alt: "Bright turquoise tidal channels between narrow island cays",
  },
  {
    key: "yukon",
    name: "Yukon Delta",
    place: "Alaska, USA",
    sensor: "Landsat 7 · ETM+",
    date: "22 Sep 2002",
    article: "yukon-delta-alaska-72762",
    credit: "NASA Earth Observatory, Jesse Allen and Robert Simmon, with USGS Landsat data",
    alt: "Sediment along the coast and the branching Yukon Delta",
  },
];
export type Sample = (typeof samples)[number];
export type Scene = { src: string; file: File; image: Inspection; sample?: Sample };
export const address = (item: Sample) => "/scenes/" + item.key + ".jpg";
export const source = (item: Sample) =>
  "https://science.nasa.gov/earth/earth-observatory/" + item.article + "/";
