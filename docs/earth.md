# Earth daylight texture

The Solar System’s Earth uses NASA’s 2002 *Blue Marble* mosaic, **Land Surface, Ocean Color, Sea Ice, and Clouds**. Reto Stöckli created the surface, shallow-water and cloud imagery at NASA Goddard Space Flight Center. Robert Simmon produced the ocean-color and compositing enhancements. The cloud layer combines satellite observations from several days and is baked into this image. [NASA’s Blue Marble project and full credits](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) · [Individual source JPEG](https://assets.science.nasa.gov/content/dam/science/esd/eo/content-feature/bluemarble/images/land_ocean_ice_cloud_2048.jpg)

Use the Guide credit **Earth imagery · NASA Goddard Space Flight Center / Reto Stöckli and Robert Simmon**. NASA makes this material available for reuse and asks for source acknowledgment. Its guidelines expressly include texture maps used in computer graphical simulations. [NASA Earth imagery reuse policy](https://science.nasa.gov/earth/faq/) · [NASA media usage guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)

The 2048 × 1024 RGB raster is a complete equirectangular world map. North is at the top, east runs to the right, Greenwich is at the horizontal midpoint, and the antimeridian is the left/right seam. The export preserves the full source pixels’ geographic extent, orientation and original polar regions. The only processing was WebP encoding at quality 82. The local file `src/assets/earth-day.webp` is 497,558 bytes.

Use an sRGB color map on an outward-facing Three.js `SphereGeometry` with the default `TextureLoader` vertical flip. In an unrotated mesh this places the north pole at local +Y, Greenwich at +X and 90°W at +Z.
