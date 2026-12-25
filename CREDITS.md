# Credits

Terra Viva is a work by Francesco Mariano (composition and development). The code is released under the Apache License 2.0 (see [LICENSE](LICENSE)). The images, the third-party shader code and the data listed here keep the licences of their owners.

## Satellite images

The app loads twenty images from `public/images/`, in five sets (ice, forests, oceans, cities, atmosphere). This repository includes the four ESA images for which an open licence permitting redistribution was verified. The other sixteen are replaced by generated placeholders with the same file name and the same size (2048 x 2048 pixels), so the code runs unchanged. The [online version](https://terraviva.francescomariano.art/) shows all twenty.

### Images included

| File | Image | Credit | Licence | Changes |
|---|---|---|---|---|
| `forests/forests-01.webp` | [Amazon rainforest](https://www.esa.int/ESA_Multimedia/Images/2021/03/Amazon_rainforest), ESA | Contains modified Copernicus Sentinel data (2019), processed by ESA | [CC BY-SA 3.0 IGO](https://creativecommons.org/licenses/by-sa/3.0/igo/) | Resized to 2048 x 2048 pixels, WebP |
| `forests/forests-02.webp` | [Bolivian forest comparing Sentinel-2 and Biomass](https://www.esa.int/ESA_Multimedia/Images/2025/06/Bolivian_forest_comparing_Sentinel-2_and_Biomass), ESA | ESA | [CC BY-SA 3.0 IGO](https://creativecommons.org/licenses/by-sa/3.0/igo/) | Centre square crop, resized to 2048 x 2048 pixels, WebP |
| `forests/forests-03.webp` | [Earth from Space: The Amazon plume](https://www.esa.int/ESA_Multimedia/Images/2024/03/Earth_from_Space_The_Amazon_plume), ESA | Contains modified Copernicus Sentinel data (2022), processed by ESA | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Centre square crop, resized to 2048 x 2048 pixels, WebP |
| `oceans/oceans-04.webp` | [Belize reef from Sentinel-2C](https://www.esa.int/ESA_Multimedia/Images/2024/09/Belize_reef_from_Sentinel-2C), ESA | Contains modified Copernicus Sentinel data (2024), processed by ESA | [CC BY-SA 3.0 IGO](https://creativecommons.org/licenses/by-sa/3.0/igo/) | Top band with the EU, Copernicus and ESA logos cropped out, square crop, resized to 2048 x 2048 pixels, WebP |

Each adapted file carries the licence of its source, CC BY-SA 3.0 IGO for `forests-01`, `forests-02` and `oceans-04`, CC BY 4.0 for `forests-03`. Their use here implies no endorsement by ESA. The three forest images were resized and converted with `scripts/process-satellite-images.sh`, with a centred square crop where the original is not square. The script deletes the source files after converting them, so it should run on working copies. For `oceans-04` a 3540 x 3540 square starting at x = 150 and y = 300 was cropped from the 3840 x 3840 ESA original, then resized to 2048 x 2048 and saved as WebP at quality 85.

### Screenshots

Three screenshots in `docs/screenshots/` show the app's interface, framing and shader effects over the included images. The fourth shows the start screen.

| File | Image shown | Licence of the screenshot |
|---|---|---|
| `explore.png` | `forests-02` | [CC BY-SA 3.0 IGO](https://creativecommons.org/licenses/by-sa/3.0/igo/) |
| `climate-data.png` | `forests-01` | [CC BY-SA 3.0 IGO](https://creativecommons.org/licenses/by-sa/3.0/igo/) |
| `sonification.png` | `forests-03` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `welcome.png` | none | Apache License 2.0 |

### Images replaced by placeholders

| File | Original image | Source | Reason for the placeholder |
|---|---|---|---|
| `ice/ice-01.webp` | [Antarctic Summer Midnight Captured by Sentinel-2](https://dataspace.copernicus.eu/gallery/2024-12-29-antarctic-summer-midnight-captured-sentinel-2) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `ice/ice-03.webp` | [The Brunt Ice Shelf in Antarctica](https://dataspace.copernicus.eu/gallery/2023-1-26-brunt-ice-shelf-antarctica) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `ice/ice-04.webp` | [Gunnbjorn Fjeld: The Highest Peak in Greenland](https://dataspace.copernicus.eu/gallery/2024-10-31-gunnbjorn-fjeld-highest-peak-greenland) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `forests/forests-05.webp` | [CDSE Expands with First Copernicus LCFM Products](https://dataspace.copernicus.eu/gallery/2020-12-31-cdse-expands-first-copernicus-lcfm-products) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `oceans/oceans-01.webp` | [Shark Bay's Seagrass Meadows: Vital Ecosystems for Life on Earth](https://dataspace.copernicus.eu/gallery/2026-1-19-shark-bays-seagrass-meadows-vital-ecosystems-life-earth) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `oceans/oceans-02.webp` | [A Clear View of Faial, Azores, Portugal](https://dataspace.copernicus.eu/gallery/2025-3-3-clear-view-faial-azores-portugal) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `oceans/oceans-03.webp` | [Summer Vibes on the Maldives](https://dataspace.copernicus.eu/gallery/2024-6-29-summer-vibes-maldives) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `cities/cities-01.webp` | [A High Resolution View of Guimarães, European Green Capital 2026](https://dataspace.copernicus.eu/gallery/2023-6-26-high-resolution-view-guimaraes-european-green-capital-2026) | Copernicus Data Space Ecosystem gallery, Copernicus Contributing Missions | Portal terms. The image itself carries the notice "© CCME (2023), provided under COPERNICUS by the European Union and ESA, all rights reserved" |
| `cities/cities-02.webp` | [EU Space Week in Seville](https://dataspace.copernicus.eu/gallery/2023-9-23-eu-space-week-seville) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `cities/cities-03.webp` | [Earth from Space: Star cities](https://www.esa.int/ESA_Multimedia/Images/2024/12/Earth_from_Space_Star_cities) | ESA, imagery by Airbus DS and GEOSAT | No ESA licence listed on the page |
| `cities/cities-04.webp` | [The City Where Everyone Wants to Live](https://dataspace.copernicus.eu/gallery/2023-3-8-city-where-everyone-wants-live) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `cities/cities-05.webp` | [Europe at night from space](https://www.esa.int/ESA_Multimedia/Images/2025/12/Europe_at_night_from_space) | ESA/NASA/Cities at Night | ESA Standard Licence, additional permission may be required |
| `atmosphere/atmosphere-01.webp` | [Full Earth disc](https://www.esa.int/ESA_Multimedia/Images/2023/05/Full_Earth_disc) | EUMETSAT/ESA | ESA Standard Licence, additional permission may be required |
| `atmosphere/atmosphere-02.webp` | [Surface and cloud-top temperatures from MTG-Sounder](https://www.esa.int/ESA_Multimedia/Images/2026/01/Surface_and_cloud-top_temperatures_from_MTG-Sounder) | Visual produced by EUMETSAT | No ESA licence listed on the page |
| `atmosphere/atmosphere-03.webp` | [Air Quality Monitoring over South Africa](https://dataspace.copernicus.eu/gallery/2022-1-21-air-quality-monitoring-over-south-africa) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `atmosphere/atmosphere-04.webp` | [Quarterly Sentinel-2 Mosaic of Europe](https://dataspace.copernicus.eu/gallery/2022-10-1-quarterly-sentinel-2-mosaic-europe) | Copernicus Data Space Ecosystem gallery | Portal terms |

"Portal terms" refers to section 3 of the [Copernicus Data Space Ecosystem terms and conditions](https://dataspace.copernicus.eu/terms-and-conditions). Copernicus Sentinel data are free and open under the [legal notice on the use of Copernicus Sentinel data and Service Information](https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice), which still allows limits for third-party rights. The other contents of the portal, images included, are for non-commercial use, and the terms grant no right to redistribute them. A new rendering made from Copernicus Sentinel data is credited "Copernicus Sentinel data [Year]", or "Contains modified Copernicus Sentinel data [Year]" when modified, after checking the dataset and any third-party restrictions. The legal notice gives separate wording for Copernicus Service information.

The placeholders are made by `scripts/generate-placeholders.py` with the colour palettes the app already uses for its procedural textures (`src/visual/SatelliteLayer.js`). Each one carries the label "Placeholder image, see CREDITS.md". Since the synthesis reads the pixels, the placeholders also change the sound of the sections where they appear.

## Climate data

`public/data/climate-data.json` holds one value a year for the years selected for the composition, taken or derived from the datasets below, downloaded on 25 December 2026. Between those years the app interpolates linearly. Outside the years covered by a series it uses the nearest available value. For research, use the original datasets. The values follow the terms of the datasets they come from.

| Series | Points | Years | Unit in the file | Source |
|---|---|---|---|---|
| Global temperature, January-December mean | 44 | 1950-2025 | °C anomaly against 1951-1980 | NASA GISS, GISTEMP v4, [GLB.Ts+dSST.csv](https://data.giss.nasa.gov/gistemp/tabledata_v4/GLB.Ts+dSST.csv) |
| Atmospheric CO₂, annual mean | 34 | 1959-2025 | ppm | NOAA Global Monitoring Laboratory, Mauna Loa, [co2_annmean_mlo.csv](https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_annmean_mlo.csv) |
| Arctic sea ice extent, September mean | 32 | 1979-2025 | million km² | NSIDC, Sea Ice Index v4, [N_09_extent_v4.0.csv](https://noaadata.apps.nsidc.org/NOAA/G02135/north/monthly/data/N_09_extent_v4.0.csv) |
| Global mean sea level, annual mean | 24 | 1993-2024 | mm above the 1993 mean | NOAA Laboratory for Satellite Altimetry (STAR), [slr_sla_gbl_free_ref_90.csv](https://www.star.nesdis.noaa.gov/socd/lsa/SeaLevelRise/slr/slr_sla_gbl_free_ref_90.csv) |

The CO₂ series starts in 1959, the first full year of the Mauna Loa record. Its values up to April 1974 come from the Scripps Institution of Oceanography, and those from December 2022 to 4 July 2023 from the Maunakea Observatories, as the NOAA file explains. The sea-level values were computed for this work from the STAR file, seasonal signals removed and without glacial isostatic adjustment. Each one is the mean of all the observations of the reference altimeter missions in a calendar year, every observation with the same weight, minus the 1993 mean. The STAR file ends in February 2025, so the last full year is 2024 and the app keeps that value for 2025.

References requested by the providers

- GISTEMP Team, 2026: GISS Surface Temperature Analysis (GISTEMP), version 4. NASA Goddard Institute for Space Studies. Dataset accessed 2026-12-25 at https://data.giss.nasa.gov/gistemp/.
- Lenssen, N., G.A. Schmidt, M. Hendrickson, P. Jacobs, M. Menne, and R. Ruedy, 2024: A GISTEMPv4 observational uncertainty ensemble. *J. Geophys. Res. Atmos.*, 129, no. 17, e2023JD040179, https://doi.org/10.1029/2023JD040179
- Dr. Xin Lan, NOAA/GML (https://gml.noaa.gov/ccgg/trends/) and Dr. Ralph Keeling, Scripps Institution of Oceanography (https://scrippsco2.ucsd.edu/).
- Fetterer, F., Knowles, K., Meier, W. N., Savoie, M., Windnagel, A. K. & Stafford, T. (2025). Sea Ice Index (G02135, Version 4). Boulder, Colorado USA. National Snow and Ice Data Center. https://doi.org/10.7265/a98x-0f50. September monthly extent, Northern Hemisphere, accessed 2026-12-25.
- Altimetry data are provided by NOAA Laboratory for Satellite Altimetry.

## Texts

The short texts that appear over the images come from `public/data/fallback-texts.json`, in Italian and English, and from the captions written in `src/modes/AutoPerformanceMode.js`. They describe the locations shown in the original images, even when a placeholder is displayed.

## Third-party code

- The 2D simplex noise in `src/visual/shaders/colorshift.glsl` and `src/visual/shaders/dissolve.glsl` comes from [webgl-noise](https://github.com/stegu/webgl-noise) by Ian McEwan, Ashima Arts, and Stefan Gustavson, MIT licence. The notice is in [NOTICE](NOTICE).
- The film grain in `src/visual/shaders/grain.glsl` uses a sine-free hash after Dave Hoskins' "Hash without Sine".
- The pink noise of the Sonification and Climate Data modes uses Paul Kellet's filter coefficients.

## Software and fonts

- [three.js](https://threejs.org/) 0.166.1, MIT licence.
- Build tools, [Vite](https://vite.dev/) 5.4.21, MIT licence, and Terser 5.46.0, BSD-2-Clause licence. `package-lock.json` records the versions and declared licences of the npm dependencies.
- EB Garamond, DM Sans and JetBrains Mono, loaded at run time from Google Fonts under the SIL Open Font License 1.1. They are not part of this repository.

## References in the app

- Schumann, W. O. (1952). Über die strahlungslosen Eigenschwingungen einer leitenden Kugel, die von einer Luftschicht und einer Ionosphärenhülle umgeben ist. *Zeitschrift für Naturforschung A*, 7(2), 149-154. https://doi.org/10.1515/zna-1952-0202
- Nickolaenko and Hayakawa (2002). *Resonances in the Earth-Ionosphere Cavity*. Kluwer Academic Publishers.
