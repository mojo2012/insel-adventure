/**
 * Insel Adventure - icons, tool belt and the inventory.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      isTreeFruit, ITEMS, S, home, TOOLS, TOOL_ORDER, initAudio, sfx, costText, equipTool
    } = game;
    var $ = function (id) { return document.getElementById(id); };


    /* ================= HUD ================= */
    var ICONS = {
      coconut: '<svg width="30" height="30" viewBox="0 0 32 32"><circle cx="16" cy="18" r="10" fill="#7a5a34"/><path d="M16 8c0-3 2-5 5-5-1 3-3 4.6-5 5z" fill="#4da653"/><circle cx="12.5" cy="15" r="1.6" fill="#4a3820"/><circle cx="19.5" cy="15" r="1.6" fill="#4a3820"/><circle cx="16" cy="20" r="1.6" fill="#4a3820"/></svg>',
      apple: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 10c-1.5-2.6-5-3.4-7.8-1.8C4.6 10.3 4 16 6 21.4c1.7 4.6 4.6 7 7 6.4 1-.3 2-.3 3 0 2.4.6 5.3-1.8 7-6.4C25 16 24.4 10.3 20.8 8.2 18 6.6 17.5 7.4 16 10z" fill="#d92323"/><path d="M16 10c-.2-2.6 1-4.6 3-6" stroke="#6d4c2f" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M17.5 6.5c1.8-1.8 4.4-2 6.4-1-.6 2.2-2.6 3.6-5 3.4-1.2-.1-1.8-1.2-1.4-2.4z" fill="#4da653"/><ellipse cx="11" cy="15" rx="2.2" ry="3.4" fill="#ff8a7a" opacity=".75" transform="rotate(-18 11 15)"/></svg>',
      pear: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 10c0-3 .6-5 2-7" stroke="#6d4c2f" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M17 7c2-3 5-4 8-3-1 3-4 5-8 3z" fill="#4da653"/><path d="M16 8c3 0 4 3 4.5 6 .7 3 4.5 5 4.5 9 0 4-4 6-9 6s-9-2-9-6c0-4 3.8-6 4.5-9C12 11 13 8 16 8z" fill="#c9c23a"/><ellipse cx="12" cy="21" rx="2" ry="3.6" fill="#eee98a" opacity=".8"/></svg>',
      plum: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 10c0-3 .6-5 2-7" stroke="#6d4c2f" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M17 7c2-3 5-4 8-3-1 3-4 5-8 3z" fill="#4da653"/><ellipse cx="16" cy="19" rx="8.5" ry="10" fill="#5a3286"/><path d="M17 9.5c2.5 5 2.5 13 0 19" stroke="#3e2062" stroke-width="1.6" fill="none"/><ellipse cx="11.5" cy="16" rx="2" ry="4" fill="#a68acb" opacity=".8"/></svg>',
      cherry: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M10 21C11 13 14 7 21 4c1 6 1 11 1 15" stroke="#6b8a3a" stroke-width="1.8" fill="none"/><path d="M20 4c3-2 6-1 8 1-2 3-6 3-8-1z" fill="#4da653"/><circle cx="10" cy="23" r="6" fill="#c01424"/><circle cx="22" cy="22" r="6" fill="#d42434"/><circle cx="8" cy="21" r="1.7" fill="#ff9aa2"/><circle cx="20" cy="20" r="1.7" fill="#ff9aa2"/></svg>',
      orange: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M17 7c2-3 5-4 8-3-1 3-4 5-8 3z" fill="#4da653"/><circle cx="16" cy="18" r="10.5" fill="#f08a1c"/><circle cx="16" cy="9" r="1.5" fill="#6b8a3a"/><circle cx="12" cy="14" r="2.6" fill="#ffc070" opacity=".85"/><circle cx="19" cy="21" r=".8" fill="#c96a0c"/><circle cx="15" cy="24" r=".8" fill="#c96a0c"/><circle cx="21" cy="16" r=".8" fill="#c96a0c"/></svg>',
      walnut: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 5c7 2 10 8 9.5 13S21 28 16 28 7 23 6.5 18 9 7 16 5z" fill="#b98a54"/><path d="M16 5v23M11 11c2 2-1 4 1 6s-1 4 1 6M21 11c-2 2 1 4-1 6s1 4-1 6" stroke="#7d5830" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
      chestnut: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 5c2 4 10 6 10 14 0 6-5 8-10 8S6 25 6 19C6 11 14 9 16 5z" fill="#6e3318"/><path d="M7 21c3 3 15 3 18 0-1 4-5 6-9 6s-8-2-9-6z" fill="#d8b48a"/><path d="M10 17c.5-3 2-5 4-6" stroke="#c07a50" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
      hazelnut: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M7 14c0-6 4-9 9-9s9 3 9 9l-3-2-3 3-3-3-3 3-3-3z" fill="#8aa24a"/><path d="M8 14c2-1 14-1 16 0 1 7-4 13-8 14-4-1-9-7-8-14z" fill="#b87a40"/><path d="M12 17c0 3 1 6 3 8" stroke="#e0b080" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M7 14c0-6 4-9 9-9s9 3 9 9l-3-1.5-3 2.5-3-2.5-3 2.5-3-2.5z" fill="#8aa24a"/></svg>',
      berry: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 12c-1-4 1-7 5-8 0 4-2 7-5 8z" fill="#4da653"/><circle cx="11" cy="17" r="6" fill="#d93a4e"/><circle cx="21" cy="17" r="6" fill="#c22e42"/><circle cx="16" cy="24" r="6" fill="#e84a5e"/><circle cx="9" cy="15" r="1.7" fill="#ffb3bc"/><circle cx="19" cy="15" r="1.7" fill="#ffb3bc"/><circle cx="14" cy="22" r="1.7" fill="#ffc9cf"/></svg>',
      wood: '<svg width="30" height="30" viewBox="0 0 32 32"><rect x="3" y="11" width="24" height="10" rx="5" fill="#8a6544"/><circle cx="27" cy="16" r="5" fill="#d9b98a"/><circle cx="27" cy="16" r="2.6" fill="none" stroke="#b08d57" stroke-width="1.4"/><path d="M6 14.5h15M6 18h13" stroke="#6d4c2f" stroke-width="1.6" stroke-linecap="round"/></svg>',
      stone: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 24 9 12l8-5 9 6 1 11z" fill="#8d8a80"/><path d="M9 12l8 4 9-3M17 16l-1 8" stroke="#6d6a61" stroke-width="1.6" fill="none"/><path d="M9 12l8-5 3 6-8 3z" fill="#a5a29a"/></svg>',
      fire: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M16 2c2 5 8 8.5 8 15a8 8 0 1 1-16 0c0-4 2.4-6.6 4.4-9.4.7 2 1.8 3.2 3.6 4C15.4 8.4 15.2 5 16 2z" fill="#f59a23"/><path d="M16 13c1.2 2.6 4 4.2 4 7.4a4 4 0 1 1-8 0c0-3.2 2.8-4.8 4-7.4z" fill="#ffd23e"/></svg>',
      hut: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M3 15 16 4l13 11-2.4 2.6L16 8.4 5.4 17.6z" fill="#c2a15a"/><rect x="8" y="16" width="16" height="11" fill="#9a7448"/><rect x="13.5" y="19" width="5" height="8" fill="#4a3820"/><path d="M8 20h16M8 23.5h16" stroke="#75543a" stroke-width="1.3"/></svg>',
      house: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M2 14 16 3l14 11-2.4 2.6L16 7.4 4.4 16.6z" fill="#9a4a38"/><rect x="6" y="15" width="20" height="13" fill="#e6d9bd"/><rect x="13.5" y="19" width="5" height="9" fill="#5f4128"/><rect x="8" y="18" width="4" height="4" fill="#ffd98a"/><rect x="20" y="18" width="4" height="4" fill="#ffd98a"/><rect x="22" y="5" width="3.4" height="6" fill="#8d7a6a"/></svg>',
      mat: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M9 7h20l-6 19H3z" fill="#c9a862"/><path d="M8.2 9.6h20M7.4 12.2h20M6.6 14.8h20M5.8 17.4h20M5 20h20M4.2 22.6h20" stroke="#a07f42" stroke-width="1"/><path d="m13 7-6 19M19 7l-6 19M25 7l-6 19" stroke="#6b4f2a" stroke-width="1.1"/><rect x="8" y="4" width="22" height="5" rx="2.5" fill="#dcbf7c" stroke="#8a6a35" stroke-width=".8"/></svg>',
      sleepMat: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M8 9h17v14H8z" fill="#c9a862"/><path d="M8 11.8h17M8 14.6h17M8 17.4h17M8 20.2h17" stroke="#a07f42" stroke-width="1"/><ellipse cx="25" cy="16" rx="3.6" ry="7" fill="#dcbf7c"/><path d="M25 11.4c2.6 1.4 2.6 7.6 0 9.2-2-1-2-6 0-6.4 1 .4 1 3 0 3.6" fill="none" stroke="#7d5f30" stroke-width="1.1"/><path d="M8 9c-3 2-3 12 0 14" fill="#b8954f"/><path d="M12 8.6v14.8M19.5 8.6v14.8" stroke="#6b4f2a" stroke-width="1.8"/></svg>',
      reed: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M11 29C10 20 9 14 7 8M16 29V6M21 29c1-9 2-14 4-19" stroke="#7f9a4c" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M15 28C13 20 10 17 5 16c4 3 7 7 8 12zM18 28c1-9 4-12 9-14-4 4-6 8-7 14z" fill="#94ad5a"/><rect x="14" y="4" width="4" height="9" rx="2" fill="#7a4a26"/><rect x="5" y="6" width="3.6" height="7.5" rx="1.8" fill="#8a552d" transform="rotate(-12 7 10)"/></svg>',
      well: '<svg width="38" height="38" viewBox="0 0 32 32"><rect x="6" y="7" width="2.8" height="17" fill="#7c4a26"/><rect x="23.2" y="7" width="2.8" height="17" fill="#7c4a26"/><path d="M4 9 16 2.5 28 9" fill="none" stroke="#8a4f35" stroke-width="3" stroke-linecap="round"/><rect x="8.8" y="10.5" width="14.4" height="2.4" fill="#9a6b3f"/><path d="M16 13v4.5" stroke="#5f4128" stroke-width="1.5"/><path d="M13.8 17.5h4.4l-.8 3.6h-2.8z" fill="#6b4a2c"/><ellipse cx="16" cy="26.5" rx="11" ry="3.8" fill="#8d979f"/><ellipse cx="16" cy="25.5" rx="8.6" ry="2.7" fill="#3f9ec9"/></svg>',
      rope: '<svg width="30" height="30" viewBox="0 0 32 32"><g fill="none" stroke="#b99a5c" stroke-width="3.4"><ellipse cx="15" cy="20" rx="11" ry="6.5"/><ellipse cx="15" cy="16" rx="10" ry="6"/><ellipse cx="15" cy="12" rx="9" ry="5.4"/><path d="M24 13c4 3 4 9 2 15"/></g><path d="M5 18l2 3M10 24l1 3M18 24l0 3M6 13l2 3M12 16l0 3M19 15l1 3" stroke="#8a6f3c" stroke-width="1.2"/></svg>',
      ladder: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M10 30L13 2M24 30L21 2" stroke="#8b6239" stroke-width="3" stroke-linecap="round"/><path d="M12 7h10M11.5 12h11M11 17h12M10.5 22h13M10 27h14" stroke="#b98a55" stroke-width="2.4" stroke-linecap="round"/></svg>',
      chest: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M4 8h24l1.5 6h-27z" fill="#a06a3a"/><path d="M4 8h24l.6 2.4H3.4z" fill="#8a5a33"/><rect x="3.5" y="14" width="25" height="12" fill="#8a5a33"/><path d="M3.5 18h25M3.5 22h25" stroke="#6d4423" stroke-width="1.2"/><path d="M8 8v18M24 8v18" stroke="#5f3d1e" stroke-width="2.6"/><rect x="13.5" y="12.5" width="5" height="5.5" rx="1" fill="#3b3a3a"/><circle cx="16" cy="15.2" r="1" fill="#d9b04a"/></svg>',
      cabinet: '<svg width="38" height="38" viewBox="0 0 32 32"><rect x="4" y="3" width="24" height="3" rx="1" fill="#6d4423"/><rect x="6" y="6" width="20" height="21" fill="#8a5a33"/><rect x="8" y="8.5" width="7" height="7.5" fill="#a06a3a"/><rect x="17" y="8.5" width="7" height="7.5" fill="#96622f"/><rect x="8" y="17.5" width="7" height="7" fill="#96622f"/><rect x="17" y="17.5" width="7" height="7" fill="#a06a3a"/><path d="M16 6v21" stroke="#5f3d1e" stroke-width="1.6"/><circle cx="14.2" cy="16.5" r="1.3" fill="#3d2c1a"/><circle cx="17.8" cy="16.5" r="1.3" fill="#3d2c1a"/><rect x="5" y="27" width="22" height="2.4" fill="#6d4423"/></svg>',
      vessel: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 11h20c0 8-4.4 14-10 14S6 19 6 11z" fill="#6b4a2c"/><ellipse cx="16" cy="11" rx="10" ry="3.2" fill="#f3ead8"/><ellipse cx="16" cy="11" rx="8.2" ry="2.3" fill="#4fc3e8"/><path d="M9 17c1.6 2.6 4 4 7 4" stroke="#8a6238" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
      bed: '<svg width="38" height="38" viewBox="0 0 32 32"><rect x="3" y="9" width="4" height="15" fill="#75543a"/><rect x="3" y="17" width="26" height="5" fill="#8a6544"/><rect x="7" y="13.5" width="22" height="4.5" rx="1.6" fill="#e8e0cc"/><rect x="15" y="14.5" width="14" height="4" rx="1.4" fill="#3e7a8a"/><rect x="7.5" y="11.5" width="7" height="3.6" rx="1.6" fill="#ffffff"/><path d="M5 22v5M27 22v5" stroke="#75543a" stroke-width="2.6"/></svg>',
      axe: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M13 29 21 9" stroke="#9a6b3f" stroke-width="3.4" stroke-linecap="round"/><path d="M17 3c5-1 9 2 10 7-3.6.4-6.4-.6-8.6-3L16 12l-3.4-3.4L16 5.2C16.3 4.3 16.6 3.6 17 3z" fill="#b9c2c9"/><path d="M23.6 5.4c1.9 1.2 3 2.8 3.4 4.6-1.6.2-3.1-.1-4.4-.9z" fill="#e3eaef"/></svg>',
      shovel: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M20 4l-8.5 13" stroke="#9a6b3f" stroke-width="3.2" stroke-linecap="round"/><path d="M17.5 2.5h6l1 4.5-4.2 1.6-3.8-2.4z" fill="#5f4128"/><path d="M11.5 16.5c-3.4 2-5 6-4.6 10.6 4.4.6 8.4-1.2 10.4-4.6l-3-4z" fill="#b9c2c9"/><path d="M9 25.5c2.4.2 4.8-.8 6.4-2.8" stroke="#e3eaef" stroke-width="1.8" fill="none"/></svg>',
      hammer: '<svg width="30" height="30" viewBox="0 0 32 32"><g transform="rotate(28 16 16)"><path d="M16 9v20" stroke="#9a6b3f" stroke-width="3.6" stroke-linecap="round"/><path d="M7 4.6h5.4l1.2 1.2h4.8l1.2-1.2H25v8.2h-5.4l-1.2-1.2h-4.8l-1.2 1.2H7z" fill="#b9c2c9"/><path d="M7 10h5.8l1 1h4.4l1-1H25v2.8h-5.4l-1.2-1.2h-4.8l-1.2 1.2H7zM7 4.6h2v8.2H7zM23 4.6h2v8.2h-2z" fill="#8d979f"/></g></svg>',
      hand: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M10 27V13.5a2.2 2.2 0 0 1 4.4 0V9a2.2 2.2 0 0 1 4.4 0v4.2a2.2 2.2 0 0 1 4.4 0v2.6a2.2 2.2 0 0 1 4.4.6c.4 5.6-1.2 9.4-4.4 11.6-3.4 2.3-8.6 1.8-11.2-1z" fill="#e8b98a"/><path d="M10 20c-2-1-4.4.4-4.2 2.6.2 2.6 2.6 4.4 5.2 4.8" fill="#d9a06b"/></svg>',
      backpack: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M11 9a5 5 0 0 1 10 0" fill="none" stroke="#5f4128" stroke-width="2.6"/><rect x="6" y="9" width="20" height="19" rx="5" fill="#3e7a8a"/><rect x="10" y="17" width="12" height="8" rx="3" fill="#2f5f6d"/><path d="M6 14h20" stroke="#2f5f6d" stroke-width="2.4"/><rect x="13.6" y="12.2" width="4.8" height="3.6" rx="1" fill="#ffd97a"/></svg>',
      fish: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M3 16c4-6 9-9 15-9 5 0 9 3.4 11 9-2 5.6-6 9-11 9-6 0-11-3-15-9z" fill="#3d8a96"/><path d="M5 16 1.5 9.5c2.4.4 4.6 1.8 6 4L6 16l1.5 2.5c-1.4 2.2-3.6 3.6-6 4z" fill="#2e6f7e"/><path d="M8 13.5c5-2 11-2 16 0" stroke="#e8b34b" stroke-width="2.2" fill="none"/><circle cx="23.5" cy="13.5" r="1.9" fill="#10181c"/><circle cx="24.2" cy="12.8" r=".6" fill="#fff"/><path d="M14 9c1.5-2.4 4-3.4 6.4-3-0.8 2.2-2.4 3.8-4.6 4.6z" fill="#4d8b96"/></svg>',
      crab: '<svg width="30" height="30" viewBox="0 0 32 32"><ellipse cx="16" cy="18" rx="8.5" ry="6" fill="#a3542f"/><path d="M9 15c2.4-1.6 11.6-1.6 14 0" stroke="#6e3b26" stroke-width="1.8" fill="none"/><circle cx="12.5" cy="10.5" r="1.8" fill="#14100c"/><circle cx="19.5" cy="10.5" r="1.8" fill="#14100c"/><path d="M12.8 12.2 13.4 14M19.2 12.2 18.6 14" stroke="#7a4a2e" stroke-width="1.8"/><path d="M8 13C5 11 3.4 8.6 3.8 5.6c2.8.2 5 1.8 6 4.4zM24 13c3-2 4.6-4.4 4.2-7.4-2.8.2-5 1.8-6 4.4z" fill="#c47a45"/><path d="M8 21 3 25M9.5 23.5 6 28M24 21l5 4M22.5 23.5 26 28" stroke="#7a452a" stroke-width="2.2" stroke-linecap="round"/></svg>',
      frog: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 25c-2-5 1-9 4-10 1-4 4-6 7-6s6 2 7 6c3 1 6 5 4 10l-5 1H10z" fill="#5f9a3a"/><ellipse cx="16" cy="21.5" rx="6" ry="4.5" fill="#d9dfa4"/><circle cx="11" cy="9.5" r="3.2" fill="#5f9a3a"/><circle cx="21" cy="9.5" r="3.2" fill="#5f9a3a"/><circle cx="11" cy="9.2" r="1.5" fill="#1c1c12"/><circle cx="21" cy="9.2" r="1.5" fill="#1c1c12"/><path d="M11 15c3 2 7 2 10 0" stroke="#2f5a1e" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>',
      net: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 28 16 15" stroke="#9a6b3f" stroke-width="3" stroke-linecap="round"/><path d="M14 13c-1 7 3 11 10 12 4-5 5-10 3-15" fill="#e9e2c4" fill-opacity=".35" stroke="#cfc39c" stroke-width="1"/><path d="M17 15l8 9M21 14l5 6M15 19l11-6M18 23l9-6" stroke="#cfc39c" stroke-width="1"/><ellipse cx="20.5" cy="10.5" rx="7.5" ry="5" transform="rotate(-20 20.5 10.5)" fill="none" stroke="#9a6b3f" stroke-width="2.2"/></svg>',
      starfish: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 3l3.2 8.2 8.8.6-6.8 5.6 2.2 8.6L16 21.4 8.6 26l2.2-8.6L4 11.8l8.8-.6z" fill="#e8762c"/><circle cx="16" cy="15" r="2" fill="#f6c88a"/><circle cx="16" cy="9" r="1.2" fill="#f6c88a"/><circle cx="10" cy="14" r="1.2" fill="#f6c88a"/><circle cx="22" cy="14" r="1.2" fill="#f6c88a"/><circle cx="12.5" cy="20.5" r="1.2" fill="#f6c88a"/><circle cx="19.5" cy="20.5" r="1.2" fill="#f6c88a"/></svg>',
      shell: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 4c6 0 11 5.4 11 12.4 0 5-3 8.6-6.4 10.6H11.4C8 25 5 21.4 5 16.4 5 9.4 10 4 16 4z" fill="#f2e2cc"/><path d="M16 6v20M10.5 8.5 12.5 26M21.5 8.5 19.5 26M6.5 13h19M7.5 19h17" stroke="#d9a88a" stroke-width="1.7" fill="none"/><rect x="11" y="25.5" width="10" height="3" rx="1.4" fill="#cbb59a"/></svg>',
      rod: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 28 25 4" stroke="#4a5d3a" stroke-width="2.6" stroke-linecap="round"/><path d="M6 28l3.4-4.4" stroke="#c8a06a" stroke-width="4" stroke-linecap="round"/><circle cx="11" cy="19" r="3" fill="none" stroke="#9a7a3c" stroke-width="2"/><path d="M25 4c2.4 4 2.4 8.4 0 12.4" stroke="#e8e4d4" stroke-width="1.4" fill="none"/><circle cx="25" cy="18.5" r="2.4" fill="#d93a2e"/><path d="M22.6 18.5h4.8" stroke="#f4f1e6" stroke-width="1.6"/></svg>',
      porcini: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 15c0-6 5-10 11-10s11 4 11 10z" fill="#8a5a33"/><path d="M5 15h22c-1 2-4 3-11 3S6 17 5 15z" fill="#d9b95e"/><path d="M12 18h8l1.6 9c-3.4 1.6-7.8 1.6-11.2 0z" fill="#e8dcc2"/></svg>',
      chanterelle: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M4 8c4 3 8 4.4 12 4.4S24 11 28 8c-.8 5-3.4 8.4-6.6 10.4L19 28h-6l-2.4-9.6C7.4 16.4 4.8 13 4 8z" fill="#f0a92e"/><path d="M9 12c2.4 2.4 4 5 4.6 8M23 12c-2.4 2.4-4 5-4.6 8M16 12.4V26" stroke="#c97e1a" stroke-width="1.7" fill="none"/></svg>',
      parasol: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M3 13C6 6 11 3.4 16 3.4S26 6 29 13c-4 1.8-8.4 2.6-13 2.6S7 14.8 3 13z" fill="#cdb894"/><circle cx="16" cy="8" r="2.4" fill="#8a5a33"/><circle cx="10" cy="10.5" r="1.5" fill="#a07a4a"/><circle cx="22" cy="10.5" r="1.5" fill="#a07a4a"/><path d="M15 15.5h2l.8 13h-3.6z" fill="#e2d4b4"/><ellipse cx="16" cy="20" rx="4" ry="1.6" fill="#f2e8d2"/></svg>',
      russula: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 15c0-6.4 5-10.6 11-10.6S27 8.6 27 15z" fill="#c23b4a"/><path d="M5 15h22c-1 2.2-4.4 3.2-11 3.2S6 17.2 5 15z" fill="#f6f0e2"/><path d="M13 18h6l1 9.4c-2.6 1.2-5.4 1.2-8 0z" fill="#ffffff"/></svg>',
      flyAgaric: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M4 16C4 8.6 9.4 4 16 4s12 4.6 12 12z" fill="#d92e22"/><circle cx="11" cy="10" r="1.9" fill="#fff"/><circle cx="19" cy="8.6" r="1.5" fill="#fff"/><circle cx="22.5" cy="13" r="1.7" fill="#fff"/><circle cx="14.5" cy="13.6" r="1.3" fill="#fff"/><path d="M13 16h6l1.2 11.4c-2.8 1.3-5.6 1.3-8.4 0z" fill="#ffffff"/></svg>',
      daisy: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 17v11" stroke="#4da653" stroke-width="2.6"/><g fill="#ffffff"><ellipse cx="16" cy="6" rx="2.6" ry="4.6"/><ellipse cx="16" cy="18" rx="2.6" ry="4.6" transform="rotate(180 16 12)"/><ellipse cx="9" cy="12" rx="4.6" ry="2.6"/><ellipse cx="23" cy="12" rx="4.6" ry="2.6"/><ellipse cx="11" cy="7" rx="4" ry="2.3" transform="rotate(-42 11 7)"/><ellipse cx="21" cy="7" rx="4" ry="2.3" transform="rotate(42 21 7)"/></g><circle cx="16" cy="12" r="3.6" fill="#f5b921"/></svg>',
      poppy: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 17v11" stroke="#4da653" stroke-width="2.6"/><path d="M16 15C10 15 6.4 11 6.8 5.6 10 4 13.6 5.2 16 8c2.4-2.8 6-4 9.2-2.4C25.6 11 22 15 16 15z" fill="#e0332a"/><circle cx="16" cy="11" r="2.6" fill="#2e2430"/></svg>',
      cornflower: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 17v11" stroke="#4da653" stroke-width="2.6"/><path d="M16 3l2 5 4.6-3.4-1 5.4 5.4.6-4 3.8 3.4 4.2-5.4-.6.4 5.4L16 19l-5.4 4.8.4-5.4-5.4.6 3.4-4.2-4-3.8 5.4-.6-1-5.4L14 8z" fill="#4a6fd9"/><circle cx="16" cy="13" r="3" fill="#7a4a9e"/></svg>',
      buttercup: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 17v11" stroke="#4da653" stroke-width="2.6"/><g fill="#ffd23e"><circle cx="16" cy="7" r="4.4"/><circle cx="9.4" cy="12" r="4.4"/><circle cx="22.6" cy="12" r="4.4"/><circle cx="12" cy="17.4" r="4.2"/><circle cx="20" cy="17.4" r="4.2"/></g><circle cx="16" cy="12.6" r="2.8" fill="#e09a1a"/></svg>',
      lavender: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M11 28c0-6 .6-10 2-14M16 28V12M21 28c0-6-.6-10-2-14" stroke="#5d8a4e" stroke-width="2.2" fill="none"/><g fill="#8a6fc9"><ellipse cx="13" cy="10" rx="2.8" ry="4.6"/><ellipse cx="16" cy="7.6" rx="3" ry="5"/><ellipse cx="19" cy="10" rx="2.8" ry="4.6"/></g></svg>',
      clover: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 18v10" stroke="#4da653" stroke-width="2.6"/><circle cx="11" cy="13" r="5" fill="#3f9e4d"/><circle cx="21" cy="13" r="5" fill="#46ad55"/><circle cx="16" cy="8.4" r="5" fill="#54bd64"/><circle cx="16" cy="15.5" r="3.4" fill="#e8a0bc"/></svg>',
      knife: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M7 25 19 13" stroke="#9a6b3f" stroke-width="4" stroke-linecap="round"/><path d="M17 15 28 4c.6 4.6-1.4 9.4-5.4 12.4L19 20z" fill="#c7d0d7"/><path d="M20.5 14.5 27 7.5c0 3.4-1.6 6.6-4.4 8.8z" fill="#e8eef2"/><rect x="15.6" y="15.6" width="4.6" height="2.6" rx="1" transform="rotate(-45 17.9 16.9)" fill="#6d6a61"/></svg>',
      birchBark: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M8 4c5-1.6 11-1.6 16 0v20c-5 1.8-11 1.8-16 0z" fill="#f4efe2"/><path d="M8 4c2 6.4 2 13.6 0 20 2.4.9 5 1.4 7.6 1.4C13.8 18.6 13.6 11 15.4 3.2 12.8 3.2 10.3 3.5 8 4z" fill="#e2d8c2"/><path d="M11 9h5M18 12h6M12 17h6M19 21h5M11 22.5h3.4" stroke="#2c2620" stroke-width="1.9" stroke-linecap="round"/></svg>',
      clay: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 23c-1-5 2.4-9 7-9.4C13.4 9.6 17.4 7 21 8.6c4 1.8 5.6 6.4 4 10.4 1.8 1.6 1.4 4.6-.8 5.6H8.4C6.4 24.4 5.4 24 5 23z" fill="#a9714b"/><path d="M10 18c2.4-1.4 5.4-1.6 8-.4M13 22h8" stroke="#8a5636" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="20" cy="13" r="2" fill="#c08a5e"/></svg>',
      clayPot: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M10 6h12l-1 3.4c3 1.8 4.6 4.8 4.6 8.2 0 5-4 8.4-9.6 8.4S6.4 22.6 6.4 17.6c0-3.4 1.6-6.4 4.6-8.2z" fill="#b3552e"/><ellipse cx="16" cy="6.4" rx="6" ry="1.9" fill="#7c3a20"/><ellipse cx="16" cy="6.2" rx="4.6" ry="1.3" fill="#3d2417"/><path d="M9.4 15c1.8 1 4 1.5 6.6 1.5s4.8-.5 6.6-1.5" stroke="#8f4426" stroke-width="2" fill="none"/></svg>',
      brick: '<svg width="30" height="30" viewBox="0 0 32 32"><rect x="3" y="7" width="26" height="8" rx="1.6" fill="#b3552e"/><rect x="3" y="17" width="26" height="8" rx="1.6" fill="#a04a28"/><path d="M11 7v8M21 7v8M6 17v8M16 17v8M26 17v8M3 15h26" stroke="#e8d9c2" stroke-width="1.7"/><path d="M5 10.5h4M23 20.5h4" stroke="#c97a4e" stroke-width="1.6" stroke-linecap="round"/></svg>',
      furnace: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M6 27c-1-8 1-14 5-17.6C13.4 7 15 6.4 16 6.4s2.6.6 5 3c4 3.6 6 9.6 5 17.6z" fill="#8d8578"/><path d="M13.4 6.6h5.2L17.8 2h-3.6z" fill="#a9714b"/><path d="M7 16.4c5.6-1.4 12.4-1.4 18 0M8 21.6c5-1.2 11-1.2 16 0" stroke="#6e675c" stroke-width="1.7" fill="none"/><path d="M11.6 27v-5.4a4.4 4.4 0 0 1 8.8 0V27z" fill="#2a1408"/><path d="M16 17.6c1 1.8 2.6 2.8 2.6 4.8a2.7 2.7 0 1 1-5.4 0c0-2 1.8-3 2.8-4.8z" fill="#f59a23"/><rect x="4" y="27" width="24" height="2.4" fill="#6e675c"/></svg>',
      charcoal: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 22 9 11l7-3 6 5 3 9z" fill="#2b2723"/><path d="M9 11l7 5 6-3M16 16l-1 6" stroke="#57504a" stroke-width="1.7" fill="none"/><path d="M9 11l7-3 2 4-6 3z" fill="#45403a"/><circle cx="13" cy="20" r="1.4" fill="#ff7a1e"/></svg>',
      ironBar: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 20 10 12h14l3 8z" fill="#9aa2ab"/><path d="M10 12h14l-2 4H12z" fill="#c3ccd4"/><path d="M5 20h22v3H5z" fill="#6e767f"/></svg>',
      copperBar: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 20 10 12h14l3 8z" fill="#c47a45"/><path d="M10 12h14l-2 4H12z" fill="#e0a06a"/><path d="M5 20h22v3H5z" fill="#9a5a30"/></svg>',
      metalParts: '<svg width="30" height="30" viewBox="0 0 32 32"><circle cx="12" cy="13" r="6.4" fill="none" stroke="#9aa2ab" stroke-width="3.4"/><path d="M12 4v4M12 18v4M3 13h4M17 13h4M6 7l3 3M15 16l3 3M18 7l-3 3" stroke="#9aa2ab" stroke-width="3"/><path d="M19 24h9M23.5 19.5v9" stroke="#c47a45" stroke-width="3.2" stroke-linecap="round"/></svg>',
      kiln: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M4 27c1-8 5.4-13 12-13s11 5 12 13z" fill="#5d4a33"/><path d="M7 21c5.4-1.6 12.6-1.6 18 0M10 16.4c3.8-1.2 8.2-1.2 12 0" stroke="#4a3a28" stroke-width="1.8" fill="none"/><ellipse cx="16" cy="13.6" rx="3.4" ry="1.5" fill="#2a1408"/><path d="M14 10c-1.4-2.4 1.4-3.4 0-6M19 10.6c-1.4-2.4 1.4-3.4 0-6" stroke="#b8b4ac" stroke-width="2" fill="none" stroke-linecap="round"/><rect x="3" y="27" width="26" height="2.4" fill="#6e675c"/></svg>',
      forge: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M5 13 16 5l11 8-2 2.4L16 9.4l-9 6z" fill="#a9714b"/><rect x="14.6" y="1.6" width="2.8" height="4.4" fill="#6e675c"/><rect x="7" y="16" width="12" height="9" fill="#8d8578"/><ellipse cx="13" cy="16.4" rx="4.6" ry="1.8" fill="#2a1408"/><path d="M13 10.4c.8 1.8 2.2 2.6 2.2 4.4a2.3 2.3 0 1 1-4.6 0c0-1.8 1.6-2.6 2.4-4.4z" fill="#f59a23"/><path d="M20 25h9l-2.4-3.4h-4z" fill="#9aa2ab"/><rect x="23" y="25" width="3" height="4" fill="#6e767f"/></svg>',
      smokehouse: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M4 12 16 4l12 8-2 2.4L16 7.4 6 14.4z" fill="#a9714b"/><rect x="21" y="2" width="3" height="6" fill="#8d7a6a"/><path d="M22.5 0c-1 1.4 1 2 0 3.4" stroke="#b8b4ac" stroke-width="1.6" fill="none"/><rect x="7" y="13" width="18" height="10" fill="#7c4a26"/><path d="M7 16.4h18M7 19.8h18" stroke="#5f4128" stroke-width="1.6"/><path d="M12 13v6M16 13v7M20 13v6" stroke="#d9c9a8" stroke-width="1.2"/><ellipse cx="12" cy="20.5" rx="1.8" ry="2.8" fill="#b5763a"/><ellipse cx="16" cy="21.5" rx="2" ry="3" fill="#9a4a34"/><ellipse cx="20" cy="20.5" rx="1.8" ry="2.6" fill="#c47a45"/><rect x="5" y="23" width="22" height="5" fill="#8d8578"/><path d="M16 23.6c.8 1.2 1.8 1.8 1.8 3a1.9 1.9 0 1 1-3.8 0c0-1.2.8-2 2-3z" fill="#f59a23"/></svg>',
      smokedFish: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M3 17c4-6 9-9 15-9 5 0 9 3.4 11 9-2 5.6-6 9-11 9-6 0-11-3-15-9z" fill="#b5763a"/><path d="M5 17 1.5 10.5c2.4.4 4.6 1.8 6 4L6 17l1.5 2.5c-1.4 2.2-3.6 3.6-6 4z" fill="#96602e"/><path d="M9 12c1.6 3.4 1.6 6.6 0 10M15 10.4c1.8 4.4 1.8 8.8 0 13.2" stroke="#7c4a26" stroke-width="1.8" fill="none"/><circle cx="23.5" cy="14.5" r="1.9" fill="#241408"/><path d="M11 7c-1-2 1-3 0-5M17 7c-1-2 1-3 0-5" stroke="#b8b4ac" stroke-width="1.7" fill="none" stroke-linecap="round"/></svg>',
      smokedMeat: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M20.6 6.4c5 1 7.8 5.4 6.6 10.2-1 4.4-5 7.4-9.6 7.6l-3.2 3.2c-1.8 1.8-4.6 1.8-6.2.2S6.4 23.4 8.2 21.6l3.2-3.2c.2-4.6 3.2-8.6 7.6-9.6z" fill="#9a4a34"/><path d="M15 14.4c1.8-2.4 5-3.2 7.6-1.8" stroke="#c97a5a" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="8.6" cy="26" r="2.6" fill="#f4ead2"/><circle cx="12" cy="28.6" r="2.2" fill="#f4ead2"/><path d="M18 5c-1-2 1-3 0-5M24 5c-1-2 1-3 0-5" stroke="#b8b4ac" stroke-width="1.7" fill="none" stroke-linecap="round"/></svg>',
      smokedCrab: '<svg width="30" height="30" viewBox="0 0 32 32"><ellipse cx="16" cy="19" rx="8.5" ry="6" fill="#b5763a"/><path d="M9 16c2.4-1.6 11.6-1.6 14 0" stroke="#7c4a26" stroke-width="1.8" fill="none"/><circle cx="12.5" cy="11.5" r="1.8" fill="#241408"/><circle cx="19.5" cy="11.5" r="1.8" fill="#241408"/><path d="M8 14C5 12 3.4 9.6 3.8 6.6c2.8.2 5 1.8 6 4.4zM24 14c3-2 4.6-4.4 4.2-7.4-2.8.2-5 1.8-6 4.4z" fill="#c98a4e"/><path d="M8 22 3 26M9.5 24.5 6 29M24 22l5 4M22.5 24.5 26 29" stroke="#8a5a30" stroke-width="2.2" stroke-linecap="round"/><path d="M13 6c-1-2 1-3 0-5M19 6c-1-2 1-3 0-5" stroke="#b8b4ac" stroke-width="1.7" fill="none" stroke-linecap="round"/></svg>',
      saltPan: '<svg width="38" height="38" viewBox="0 0 32 32"><ellipse cx="16" cy="11" rx="13" ry="4.4" fill="#a9714b"/><ellipse cx="16" cy="10.4" rx="11.4" ry="3.6" fill="#7fc6dd"/><path d="M8 9.6c2.4-1.4 5-1.6 7.4-.6M18 11.4c2.2 1 4.8.8 6.8-.4" stroke="#f7f3e8" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M6 14h20l-2.4 7H8.4z" fill="#8d8578"/><path d="M13.4 21v-3.6a2.8 2.8 0 0 1 5.6 0V21z" fill="#2a1408"/><path d="M16.2 15.8c.7 1.2 1.7 1.9 1.7 3.2a1.8 1.8 0 1 1-3.6 0c0-1.2.8-2 1.9-3.2z" fill="#f59a23"/><rect x="4" y="23.4" width="24" height="2.6" fill="#6e675c"/><path d="M11 5c-1-1.8 1-2.6 0-4.4M20 5c-1-1.8 1-2.6 0-4.4" stroke="#dfe9e6" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>',
      fishTrap: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M7 27c-1-7 1.4-13 5-16.4C13.6 8.4 15 8 16.4 8s2.8.4 4.4 2.6C24.4 14 26.8 20 25.8 27z" fill="#c9a862"/><path d="M6.4 21.4c6-1.8 13.4-1.8 19.4 0M8 15.8c5.4-1.6 11.6-1.6 17 0M11 10.8c3.6-1.2 7.8-1.2 11.4 0" stroke="#a07f42" stroke-width="1.8" fill="none"/><path d="M16.4 8v19M11.4 10.4 9.8 27M21.4 10.4 23 27" stroke="#7c4a26" stroke-width="1.5" fill="none"/><ellipse cx="16.4" cy="7.6" rx="3.4" ry="1.7" fill="#8a6a35"/><ellipse cx="16.4" cy="7.4" rx="2" ry="1" fill="#3d2c1a"/><path d="M25 6l4-3.4M29 2.6v6" stroke="#7c4a26" stroke-width="1.8" stroke-linecap="round"/><circle cx="29" cy="10.4" r="2.4" fill="#c23b2e"/><path d="M26.8 9.4h4.4" stroke="#f4ead2" stroke-width="1.6"/></svg>',
      salt: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 25c1.4-6 5.4-9.4 10-9.4S24.6 19 26 25z" fill="#f7f3e8"/><path d="M9 21.6c2-3.4 4.6-5 7.6-5M13 25h10" stroke="#d8d2c2" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="13" cy="11" r="1.5" fill="#ffffff"/><circle cx="19" cy="8.6" r="1.2" fill="#ffffff"/><circle cx="22.4" cy="13" r="1.3" fill="#ffffff"/><rect x="3" y="25" width="26" height="3" rx="1.4" fill="#a9714b"/></svg>',
      saltedFish: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M3 18c4-6 9-9 15-9 5 0 9 3.4 11 9-2 5.6-6 9-11 9-6 0-11-3-15-9z" fill="#8fa8b4"/><path d="M5 18 1.5 11.5c2.4.4 4.6 1.8 6 4L6 18l1.5 2.5c-1.4 2.2-3.6 3.6-6 4z" fill="#6e8a96"/><path d="M9 13c1.6 3.4 1.6 6.6 0 10M15 11.4c1.8 4.4 1.8 8.8 0 13.2" stroke="#f7f3e8" stroke-width="1.9" fill="none"/><circle cx="23.5" cy="15.5" r="1.9" fill="#241408"/><circle cx="11" cy="6" r="1.3" fill="#ffffff"/><circle cx="17" cy="4.4" r="1.1" fill="#ffffff"/><circle cx="22" cy="6.4" r="1.2" fill="#ffffff"/></svg>',
      saltedMeat: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M20.6 6.4c5 1 7.8 5.4 6.6 10.2-1 4.4-5 7.4-9.6 7.6l-3.2 3.2c-1.8 1.8-4.6 1.8-6.2.2S6.4 23.4 8.2 21.6l3.2-3.2c.2-4.6 3.2-8.6 7.6-9.6z" fill="#a85a4a"/><path d="M15 14.4c1.8-2.4 5-3.2 7.6-1.8" stroke="#f7f3e8" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="8.6" cy="26" r="2.6" fill="#f4ead2"/><circle cx="12" cy="28.6" r="2.2" fill="#f4ead2"/><circle cx="17" cy="4" r="1.2" fill="#ffffff"/><circle cx="23" cy="5.6" r="1.1" fill="#ffffff"/></svg>',
      birchGlue: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M11 5h10v4l2.4 3.4c.8 1.2 1.2 2.6 1.2 4.2v7c0 2-1.6 3.4-3.6 3.4H11c-2 0-3.6-1.4-3.6-3.4v-7c0-1.6.4-3 1.2-4.2L11 9z" fill="#4a3220"/><path d="M11 5h10v4H11z" fill="#6d4c2f"/><path d="M10 17c2 1.2 4 1.8 6 1.8s4-.6 6-1.8v5.4c0 1.2-1 2.2-2.2 2.2h-7.6C11 24.6 10 23.6 10 22.4z" fill="#2e1f13"/><ellipse cx="13" cy="14" rx="1.7" ry="2.6" fill="#8a6238" opacity=".8"/></svg>',
      torch: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M13 29 18.5 13l3.4 1.2L16.4 30z" fill="#8a6544"/><path d="M17.2 15.5c-1.8-2.4-1.4-5.4.6-8.4.6 1.8 1.6 2.8 3 3.4C20.2 7.6 21 4.6 23 2c.4 3.4 3.4 5.6 3.4 9.4a5.6 5.6 0 1 1-11.2 0c0-1.6.7-3 2-4.1z" fill="#f59a23" transform="translate(-3.4 1)"/><path d="M17.6 13.6c.8-1.8 2.4-2.8 2.4-5 1.4 1.6 2.6 2.8 2.6 4.8a2.9 2.9 0 1 1-5.8 0c0-.8.3-1.6.8-2.2z" fill="#ffd23e" transform="translate(-3.4 1)"/><path d="M17.8 14.8l4.6 1.6-1 2.8-4.6-1.6z" fill="#2e1f13"/></svg>',
      saw: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M4 24 12 16" stroke="#9a6b3f" stroke-width="4.4" stroke-linecap="round"/><path d="M10 18 24 4l4 4-9 9-5 4z" fill="#c7d0d7"/><path d="M14 20l2-2 1.6 1.6L20 17l1.6 1.6L24 16l1.6 1.6L28 15" stroke="#8d979f" stroke-width="1.7" fill="none"/><path d="M15 13l7-7" stroke="#e8eef2" stroke-width="2"/></svg>',
      branch: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 27C11 20 18 12 26 5" stroke="#7c4a26" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M14 18c-3-1-5-3-6-6 3 0 5.4 1.6 6.8 4.4zM19 13c.4-3.2 2-5.6 4.6-7 .4 3.2-1 6-3.8 7.8z" fill="#5da24e"/><circle cx="9" cy="23" r="2" fill="#a9714b"/></svg>',
      grassTuft: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M8 28C8 19 6.6 12 3.4 6.4M13 28c0-9-.8-16-3.4-22.4M17 28V4M21 28c.6-8.4 2.4-14.6 5.6-19.6M25 28c.4-6.4 1.8-11 4.4-14.6" stroke="#6f9a3e" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M6 28h21" stroke="#8a6238" stroke-width="2.6" stroke-linecap="round"/></svg>',
      arrow: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 27 24 8" stroke="#9a6b3f" stroke-width="2.6" stroke-linecap="round"/><path d="M20 4.6 27.4 4.6 27.4 12 23 8.4z" fill="#b9c2c9"/><path d="M5 27l-1.4-6.4 5 2.2zM5 27l6.4 1.4-2.2-5z" fill="#7f9a4c"/></svg>',
      pan: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M22 21l7 7" stroke="#8a5a30" stroke-width="3.4" stroke-linecap="round"/><circle cx="13" cy="14" r="11.5" fill="#2f3135"/><circle cx="13" cy="14" r="9" fill="#494c52"/></svg>',
      grilledFish: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M2 28 30 4" stroke="#8a6544" stroke-width="2.4" stroke-linecap="round"/><g transform="translate(3 2)"><path d="M6 15c3-4 6-5 9-5s5 2 6 5c-1 3-3 5-6 5s-6-1-9-5zM7 15l-3-4v8z" fill="#b8742e"/><path d="M11 12v6M14 11v8" stroke="#6e3f18" stroke-width="1.3"/><circle cx="18.5" cy="14" r="1" fill="#241408"/></g></svg>',
      grilledCrab: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M2 28 30 4" stroke="#8a6544" stroke-width="2.4" stroke-linecap="round"/><g transform="translate(3 2)"><ellipse cx="13" cy="15" rx="5.5" ry="4" fill="#cf5526"/><path d="M8 13 5 9M18 13l3-4M8 17l-3 2M18 17l3 2" stroke="#cf5526" stroke-width="2" stroke-linecap="round"/><circle cx="11" cy="12.4" r=".9" fill="#241408"/><circle cx="15" cy="12.4" r=".9" fill="#241408"/></g></svg>',
      grilledFrog: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M2 28 30 4" stroke="#8a6544" stroke-width="2.4" stroke-linecap="round"/><g transform="translate(3 2)"><path d="M8 9c4 0 5 3 4 6l-4 5M18 9c-4 0-5 3-4 6l4 5" stroke="#c98f3e" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g></svg>',
      panFish: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M22 21l7 7" stroke="#8a5a30" stroke-width="3.4" stroke-linecap="round"/><circle cx="13" cy="14" r="11.5" fill="#2f3135"/><circle cx="13" cy="14" r="9" fill="#494c52"/><path d="M6 15c3-4 6-5 9-5s5 2 6 5c-1 3-3 5-6 5s-6-1-9-5zM7 15l-3-4v8z" fill="#b8742e"/><path d="M11 12v6M14 11v8" stroke="#6e3f18" stroke-width="1.3"/><circle cx="18.5" cy="14" r="1" fill="#241408"/></svg>',
      panMeat: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M22 21l7 7" stroke="#8a5a30" stroke-width="3.4" stroke-linecap="round"/><circle cx="13" cy="14" r="11.5" fill="#2f3135"/><circle cx="13" cy="14" r="9" fill="#494c52"/><path d="M7 13c1-5 6-6 10-4s4 7 1 9-5 0-7 1-5-2-4-6z" fill="#8a4a22"/><path d="M10 12l6 5M13 10l5 4" stroke="#4a2410" stroke-width="1.5"/></svg>',
      panCrab: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M22 21l7 7" stroke="#8a5a30" stroke-width="3.4" stroke-linecap="round"/><circle cx="13" cy="14" r="11.5" fill="#2f3135"/><circle cx="13" cy="14" r="9" fill="#494c52"/><ellipse cx="13" cy="15" rx="5.5" ry="4" fill="#cf5526"/><path d="M8 13 5 9M18 13l3-4M8 17l-3 2M18 17l3 2" stroke="#cf5526" stroke-width="2" stroke-linecap="round"/><circle cx="11" cy="12.4" r=".9" fill="#241408"/><circle cx="15" cy="12.4" r=".9" fill="#241408"/></svg>',
      panFrog: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M22 21l7 7" stroke="#8a5a30" stroke-width="3.4" stroke-linecap="round"/><circle cx="13" cy="14" r="11.5" fill="#2f3135"/><circle cx="13" cy="14" r="9" fill="#494c52"/><path d="M8 9c4 0 5 3 4 6l-4 5M18 9c-4 0-5 3-4 6l4 5" stroke="#c98f3e" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      islandPan: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M22 21l7 7" stroke="#8a5a30" stroke-width="3.4" stroke-linecap="round"/><circle cx="13" cy="14" r="11.5" fill="#2f3135"/><circle cx="13" cy="14" r="9" fill="#494c52"/><path d="M7 11c2-3 5-3 7-1-1 3-5 4-7 1z" fill="#b8742e"/><path d="M12 17c1-3 5-4 7-1s-1 5-3 5-5-1-4-4z" fill="#8a4a22"/><path d="M6 17a3 3 0 0 1 6 0zM8.2 17h1.8v3H8.2z" fill="#d9b98a"/><circle cx="17" cy="11" r="1.2" fill="#5da24e"/></svg>',
      roast: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M20 20l6 6" stroke="#f1e6d2" stroke-width="3.4" stroke-linecap="round"/><circle cx="26.5" cy="24.5" r="2.2" fill="#f1e6d2"/><circle cx="24.5" cy="26.5" r="2.2" fill="#f1e6d2"/><path d="M4 13c0-5 4-8.500 9.500-8.500S24 9 23 15s-5 7.500-9 7S4 18 4 13z" fill="#8a4a22"/><path d="M7.500 11c1.500-2.600 4-3.600 7-3.300" stroke="#c98a4e" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>',
      meat: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M20.6 5.4c5 1 7.8 5.4 6.6 10.2-1 4.4-5 7.4-9.6 7.6l-3.2 3.2c-1.8 1.8-4.6 1.8-6.2.2S6.4 22.4 8.2 20.6l3.2-3.2c.2-4.6 3.2-8.6 7.6-9.6z" fill="#b8433a"/><path d="M15 13.4c1.8-2.4 5-3.2 7.6-1.8" stroke="#e88a7a" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="8.6" cy="25" r="2.6" fill="#f4ead2"/><circle cx="12" cy="27.6" r="2.2" fill="#f4ead2"/></svg>',
      coal: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 24 9 12l8-6 9 7 1 11z" fill="#2c2c30"/><path d="M9 12l8 5 9-4M17 17l-1 7" stroke="#55555e" stroke-width="1.8" fill="none"/><path d="M11 14l4-3 2 4-5 2z" fill="#4a4a52"/></svg>',
      quartz: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 3l5 7v14l-5 5-5-5V10z" fill="#dfe9ee"/><path d="M16 3v26M11 10h10M16 10l-5 14M16 10l5 14" stroke="#9fb6c2" stroke-width="1.6" fill="none"/><path d="M7 27l3-8 3 5zM25 27l-3-8-3 5z" fill="#c8d8e0"/></svg>',
      ironOre: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 24 9 12l8-6 9 7 1 11z" fill="#8d7a6a"/><circle cx="14" cy="15" r="2.6" fill="#c96a3a"/><circle cx="21" cy="19" r="2.2" fill="#b8552e"/><circle cx="12" cy="21" r="1.8" fill="#d97e4a"/><path d="M9 12l8 5 9-4" stroke="#6d5a4a" stroke-width="1.6" fill="none"/></svg>',
      copperOre: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 24 9 12l8-6 9 7 1 11z" fill="#7a6a5e"/><circle cx="14" cy="15" r="2.6" fill="#3fae8a"/><circle cx="21" cy="19" r="2.2" fill="#c97a4a"/><circle cx="12" cy="21" r="1.8" fill="#57c49a"/><path d="M9 12l8 5 9-4" stroke="#5e5044" stroke-width="1.6" fill="none"/></svg>',
      sulfur: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 24 9 12l8-6 9 7 1 11z" fill="#c9b458"/><circle cx="14" cy="15" r="2.8" fill="#f5d921"/><circle cx="21" cy="20" r="2.4" fill="#e8c91a"/><circle cx="11" cy="21" r="1.8" fill="#ffe95e"/><path d="M9 12l8 5 9-4" stroke="#a08a3a" stroke-width="1.6" fill="none"/></svg>',
      goldNugget: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M7 23c-1.4-5 1.6-9.4 6-10.4C14.4 8.4 18.4 6 22 7.6c4 1.8 5.4 6.4 3.8 10.4 1.6 1.8 1 4.6-1.2 5.4H9.4C8.2 23.4 7.4 23.2 7 23z" fill="#e8b921"/><path d="M11 17c2.4-1.6 5.6-1.8 8.4-.6M13 21h8" stroke="#b8891a" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="20" cy="12" r="2" fill="#ffe95e"/></svg>',
      bow: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M10 3c6 4.4 9 8.6 9 13s-3 8.6-9 13" stroke="#7c4a26" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M10 3v26" stroke="#e8e4d4" stroke-width="1.6"/><path d="M4 16h20M20 12.4 24.6 16 20 19.6" stroke="#9a6b3f" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>',
      spear: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 27 22 11" stroke="#9a6b3f" stroke-width="3" stroke-linecap="round"/><path d="M19 4.6 27.4 4.6 27.4 13 21.4 10.6z" fill="#b9c2c9"/><path d="M18.6 13.4l2.8-2.8" stroke="#6d4c2f" stroke-width="2.4"/></svg>',
      sickle: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M9 27l4.6-8.4" stroke="#9a6b3f" stroke-width="3.6" stroke-linecap="round"/><path d="M13.4 19.4C10 12.6 12.6 5.4 20 3c4.6-1.4 8.6.6 10 4-4.6-1.8-9.4-.4-12.4 3.2-2.2 2.6-2.8 6-2 9.4z" fill="#b9c2c9"/></svg>',
      trowel: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M7 25l6.4-6.4" stroke="#9a6b3f" stroke-width="3.8" stroke-linecap="round"/><path d="M13 19 24.6 7.4c1.8 4.4.6 9.4-3 12.6-3.2 2.8-7 3.4-10.6 2.4z" fill="#9aa4ab"/><path d="M16 16l6-6" stroke="#e3eaef" stroke-width="1.8"/></svg>',
      machete: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 26l5-5" stroke="#5f4128" stroke-width="4" stroke-linecap="round"/><path d="M11 21 24 8c2.4-2.4 5-3.4 7-3.2-.2 2.4-1.4 5-3.8 7.4L15 24.4z" fill="#c7d0d7"/><path d="M15 19l9.4-9.4" stroke="#eef3f6" stroke-width="1.8"/></svg>',
      bandsaw: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M8 28V5h13" stroke="#7c4a26" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M8 28h13" stroke="#7c4a26" stroke-width="3.4" stroke-linecap="round"/><path d="M21 5v23" stroke="#b9c2c9" stroke-width="2.4"/><circle cx="21" cy="7" r="3.4" fill="none" stroke="#8b9094" stroke-width="2"/><circle cx="21" cy="26" r="3.4" fill="none" stroke="#8b9094" stroke-width="2"/><path d="M11 16h7" stroke="#9a6b3f" stroke-width="2.4" stroke-linecap="round"/></svg>',
      hoe: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M7 28 22 6" stroke="#9a6b3f" stroke-width="3.2" stroke-linecap="round"/><path d="M19.5 3.5 26 8l-1.6 2.4-6-4z" fill="#8d979f"/><path d="M24.4 7.4c3 2.4 4.4 6 4 10l-6.6-4.6c1.4-1.4 2.2-3.2 2.6-5.4z" fill="#c7d0d7"/></svg>',
      scythe: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M21 29C19 21 17 13 11 5" stroke="#9a6b3f" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M18 17l4-2" stroke="#9a6b3f" stroke-width="2.6" stroke-linecap="round"/><path d="M9.6 5.4C17 1.6 25 4 29.4 12 23.4 7.6 17.400 6.800 11.800 8.800z" fill="#c7d0d7"/></svg>',
      grain: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 29V12" stroke="#b88a34" stroke-width="2"/><g fill="#e0b24a"><ellipse cx="16" cy="6" rx="2.4" ry="4"/><ellipse cx="11.600" cy="10.5" rx="2.2" ry="4" transform="rotate(-28 11.600 10.500)"/><ellipse cx="20.4" cy="10.5" rx="2.2" ry="4" transform="rotate(28 20.400 10.500)"/><ellipse cx="11.600" cy="16.5" rx="2.2" ry="4" transform="rotate(-28 11.600 16.500)"/><ellipse cx="20.4" cy="16.5" rx="2.2" ry="4" transform="rotate(28 20.400 16.500)"/></g></svg>',
      flour: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M9 10h14c3 5 4 10 3 16-6 2.4-14 2.4-20 0-1-6 0-11 3-16z" fill="#c9a87a"/><path d="M8.600 5.500c4-1.400 10.800-1.400 14.800 0L22 10H10z" fill="#b08d5e"/><ellipse cx="16" cy="6" rx="6" ry="2" fill="#fbf6ea"/><path d="M10 10h12" stroke="#7a5a34" stroke-width="2"/><path d="M16 23v-7M13 17l3 2.500 3-2.5" stroke="#8a6a3e" stroke-width="1.700" fill="none"/></svg>',
      bread: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M3 18C3 11 9 7 16 7s13 4 13 11c0 4.500-3 7-6 7H9c-3 0-6-2.500-6-7z" fill="#b8743a"/><path d="M5 17c.6-5 5.400-8 11-8s10.400 3 11 8c-6-2-16-2-22 0z" fill="#d99a55"/><path d="M10 10.500l3 4.500M15.500 9.500l3 4.700M21 10.500l3 4.5" stroke="#f3dcb0" stroke-width="1.900" stroke-linecap="round"/></svg>',
      logbook: '<svg width="30" height="30" viewBox="0 0 32 32"><rect x="8" y="3" width="19" height="26" rx="3" fill="#f4ead2"/><path d="M8 3h4v26H8z" fill="#b3552e"/><circle cx="10" cy="8" r="1.5" fill="#5c4630"/><circle cx="10" cy="14" r="1.5" fill="#5c4630"/><circle cx="10" cy="20" r="1.5" fill="#5c4630"/><circle cx="10" cy="26" r="1.5" fill="#5c4630"/><path d="M15.5 10h8M15.5 15h8M15.5 20h5.5" stroke="#8a6a45" stroke-width="2" stroke-linecap="round"/><path d="M20.5 26.5 27 20l2.4 2.4-6.5 6.5-3.2.8z" fill="#f5b921"/></svg>'
    };

    /* Slim tool belt: hand + tools only. Food and resources live in the
       inventory overlay (key I), not permanently on screen. Every slot
       explains itself: hover or focus shows name, key and short use on
       the tooltip slip, a touch long-press does the same without
       equipping, and title/aria-label carry the same words. */
    var toolSlots = {};
    var handSlot = null;
    function toolKey(type) {
      var idx = TOOL_ORDER.indexOf(type);
      return idx < 9 ? "Taste " + (idx + 1) : "Taste Q (durchwechseln) oder Inventar";
    }
    function toolTip(type) {
      if (type === "hand") {
        return { title: "Hand · Taste 0", text: "Ohne Werkzeug: sammeln, pflücken und alles anfassen." +
          (S.tools.equipped === "hand" ? " Gerade in der Hand." : " Antippen, um das Werkzeug wegzustecken.") };
      }
      var tool = TOOLS[type];
      var status = !S.tools[type] ? " Noch nicht hergestellt: " + costText(tool.cost) + "."
        : S.tools.equipped === type ? " Gerade in der Hand."
        : S.tools.stowed === type ? " Im Wasser weggesteckt, an Land wieder in der Hand."
        : " Antippen zum Ausrüsten.";
      return { title: tool.label + " · " + toolKey(type), text: tool.desc + "." + status };
    }
    function attachToolTip(el, type) {
      function show() {
        var tip = toolTip(type), rect = el.getBoundingClientRect();
        InselAdventure.Tips.show(tip.title, tip.text, rect.left + rect.width / 2, rect.top);
      }
      el.addEventListener("mouseenter", show);
      el.addEventListener("focus", show);
      el.addEventListener("mouseleave", function () { InselAdventure.Tips.hide(); });
      el.addEventListener("blur", function () { InselAdventure.Tips.hide(); });
      return InselAdventure.Tips.longPress(el, show);
    }
    (function buildToolBelt() {
      var belt = $("toolbelt");
      var hb = document.createElement("button");
      hb.type = "button";
      hb.className = "toolSlot";
      hb.id = "tool-hand";
      hb.innerHTML = '<span class="tkey">0</span>' + ICONS.hand;
      var swallowHand = attachToolTip(hb, "hand");
      hb.addEventListener("click", function () {
        if (swallowHand()) return;
        InselAdventure.Tips.hide();
        initAudio();
        equipTool("hand", true);
      });
      belt.appendChild(hb);
      handSlot = hb;
      TOOL_ORDER.forEach(function (type, idx) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "toolSlot";
        b.id = "tool-" + type;
        b.innerHTML = '<span class="tkey">' + (idx < 9 ? idx + 1 : "Q") + "</span>" + ICONS[type];
        var swallow = attachToolTip(b, type);
        b.addEventListener("click", function () {
          if (swallow()) return;
          InselAdventure.Tips.hide();
          initAudio();
          if (S.tools[type]) game.building.takeTool(type);
          else {
            game.buildMenu.openBuildTab("tools");
            game.hud.toast(TOOLS[type].label + " hast du noch nicht — stelle das Werkzeug im Bau-Menü her (" +
              costText(TOOLS[type].cost) + ").");
          }
        });
        belt.appendChild(b);
        toolSlots[type] = b;
      });
    })();
    function refreshToolBelt() {
      if (handSlot) {
        handSlot.classList.toggle("equipped", S.tools.equipped === "hand");
        var hand = toolTip("hand");
        handSlot.title = hand.title + " — " + hand.text;
        handSlot.setAttribute("aria-label", handSlot.title);
      }
      TOOL_ORDER.forEach(function (type) {
        var el = toolSlots[type];
        if (!el) return;
        el.classList.toggle("equipped", !!S.tools[type] && S.tools.equipped === type);
        el.classList.toggle("locked", !S.tools[type]);
        var tip = toolTip(type);
        el.title = tip.title + " — " + tip.text;
        el.setAttribute("aria-label", el.title);
        if (S.tools.equipped === type && el.scrollIntoView) {
          el.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      });
    }

    /* ================= Inventory overlay + logbook + icon rail =================
       Factorio-style grid with every carried item. The panel is rebuilt
       only when its data signature changes (refreshHUD runs several
       times per second; rebuilding constantly made frames flicker). */
    /* Category tabs (Alle / Nahrung / Materialien / Werkzeuge /
       Baustoffe / Sonstiges). Unknown items - rare bonus materials
       and hunted meat - have no slot at all until first found. */
    var INV_SLOTS = 48;
    var invTab = "all";
    var invSelected = "coconut";
    function knownItems() {
      if (!Array.isArray(S.knownItems)) {
        S.knownItems = InselAdventure.ItemCatalog.normalizeKnown(null, S.inv, []);
      }
      return S.knownItems;
    }
    /**
     * First time an item is obtained: it becomes permanently visible
     * in the inventory, with a toast and a logbook entry. Returns
     * true when this was the discovery.
     */
    function discoverItem(type) {
      if (!InselAdventure.ItemCatalog.discover(knownItems(), type)) return false;
      game.logbook.recordDiscovery("find", "item-" + type,
        ITEMS[type].label + " entdeckt");
      game.hud.toast("Neu entdeckt: " + ITEMS[type].label +
        "! Ab jetzt im Inventar (Taste I) und im Logbuch eingetragen.");
      sfx.fanfare();
      return true;
    }
    /** Bank a rare bonus material: count, discovery, clear message. */
    function gainRare(type) {
      S.inv[type] = (S.inv[type] || 0) + 1;
      var isNew = discoverItem(type);
      if (!isNew) {
        game.hud.toast("Seltener Fund: +1 " + ITEMS[type].label +
          " (" + S.inv[type] + " dabei).");
      }
      game.hud.bumpChip(type);
    }
    var invSignature = "";
    var invSlotEls = {};
    function invItemInfo(type) {
      if (type === "vessel") {
        return {
          name: "Trinkgefäß",
          count: S.vessel.owned ? S.vessel.water + "/3" : "0",
          owned: S.vessel.owned,
          desc: S.vessel.owned
            ? "Wasser: " + S.vessel.water + "/3 Schluck. An Fluss, See oder Brunnen füllen, unterwegs daraus trinken (Taste R)."
            : "Noch nicht gebastelt. Aus 1 Kokosnuss, ganz ohne Werkzeuge.",
          action: S.vessel.owned ? "Trinken / Füllen" : "Herstellen",
          actionKind: S.vessel.owned ? "vessel" : "craftVessel"
        };
      }
      if (TOOLS[type]) {
        var t = TOOLS[type];
        var owned = !!S.tools[type];
        var equipped = owned && S.tools.equipped === type;
        return {
          name: t.label, count: owned ? "1" : "0", owned: owned,
          desc: t.desc + (owned
            ? (equipped ? " — gerade ausgerüstet."
              : S.tools.stowed === type ? " — im Wasser weggesteckt, wird an Land wieder ausgerüstet."
              : " — am Werkzeuggürtel.")
            : " — noch nicht hergestellt. Kosten: " + costText(t.cost) + "."),
          action: owned ? (equipped ? "Ausgerüstet" : "Ausrüsten") : "Herstellen",
          actionKind: owned ? (equipped ? "none" : "equip") : "craftTool"
        };
      }
      var item = ITEMS[type];
      var food = isTreeFruit(type) || InselAdventure.CookRules.isCooked(type) || ["coconut", "berry", "fish", "crab", "meat", "roast", "bread",
        "smokedFish", "smokedMeat", "smokedCrab", "saltedFish", "saltedMeat", "frog",
        "porcini", "chanterelle", "parasol", "russula"].indexOf(type) >= 0;
      var desc;
      if (type === "fish") desc = "Frisch gefangen. Essen gegen Hunger — am besten dort angeln, wo du Fische im Wasser siehst. Am Lagerfeuer kannst du ihn grillen oder in der Pfanne braten. Im Räucherofen wird daraus besonders sättigender geräucherter Fisch. Im Schrank einlagerbar.";
      else if (type === "crab") desc = "Am Strand oder im Flachwasser gefangen. Essen gegen Hunger — am Lagerfeuer gegrillt oder gebraten macht er satter, im Räucherofen wird daraus besonders sättigender geräucherter Krebs. Im Schrank einlagerbar.";
      else if (type === "frog") desc = "Mit dem Kescher am ruhigen Ufer gefangen, wo Seerosen wachsen. Froschschenkel stillen etwas Hunger, am Lagerfeuer gegrillt oder gebraten mehr. Im Schrank einlagerbar.";
      else if (type === "starfish") desc = "Am Strand oder tauchend am Meeresgrund gefunden. Ein hübsches Fundstück — im Schrank einlagerbar.";
      else if (type === "shell") desc = "Kleine Muschel vom Strand oder vom Meeresgrund. Sammelstück — im Schrank einlagerbar.";
      else if (type === "flyAgaric") desc = "Giftig! Der Fliegenpilz ist kein Essen — nur ein hübsches, gefährliches Fundstück aus dem dichten Wald. Im Schrank einlagerbar.";
      else if (InselAdventure.ForageRules.isMushroom(type)) desc = "Im dichten Wald gepflückt. Essen gegen Hunger. Im Schrank einlagerbar.";
      else if (InselAdventure.ForageRules.isFlower(type)) desc = "Auf der Blumenwiese gepflückt. Ein hübsches Fundstück — im Schrank einlagerbar.";
      else if (type === "birchBark") desc = "Von einer lebenden Birke geschnitten. Im Tongefäß über dem Lagerfeuer wird daraus Birkenkleber. Im Schrank einlagerbar.";
      else if (type === "clay") desc = "Beim Graben gefunden, am häufigsten in feuchter Erde nahe Fluss oder See. Aus 3 Lehm formst du ein Tongefäß, im Schmelzofen brennst du daraus Ziegel. Im Schrank einlagerbar.";
      else if (type === "clayPot") desc = "Arbeitsgefäß aus Lehm zum Birkenkleber-Herstellen am Lagerfeuer — kein Trinkgefäß, es wird dabei nicht verbraucht. Im Schrank einlagerbar.";
      else if (type === "birchGlue") desc = "Werkstoff aus Birkenrinde, im Tongefäß über dem Lagerfeuer ausgeschmolzen — daraus machst du mit Holz Fackeln (Taste B, Versorgung). Im Schrank einlagerbar.";
      else if (type === "torch") desc = "Aus 1 Birkenkleber und 1 Holz hergestellt (ergibt 2 Stück). Mit T anzünden — jede Fackel brennt fünf Minuten und wird dabei verbraucht. Im Schrank einlagerbar.";
      else if (type === "reed") desc = "Am Ufer von Seen und Flüssen mit dem Messer geschnitten. Baumaterial: Aus 6 Schilf bindest du eine Matte. Im Schrank einlagerbar.";
      else if (type === "grain") desc = "Aus wildem Getreide auf der Wiese, von deinem Feld oder aus alten Tonkrügen. Mit der Hacke ein Feld umackern, dann säen: Aus 1 Korn werden " + InselAdventure.Farm.YIELD + ". 3 Körner ergeben 1 Mehl für Brot. Im Schrank einlagerbar.";
      else if (type === "flour") desc = "Aus 3 Körnern gemahlen (Taste B, Versorgung). Am Lagerfeuer backst du aus 2 Mehl ein Brot. Im Schrank einlagerbar.";
      else if (type === "bread") desc = "Am Lagerfeuer gebacken. Macht richtig satt. Im Schrank einlagerbar.";
      else if (type === "sleepMat") desc = "Eingerollte Schilfmatte. Auslegen, darauf schlafen und wieder mitnehmen. Im Schrank einlagerbar.";
      else if (type === "branch") desc = "Ast von einem lebenden Baum (Machete, Taste Q) oder aus hohem Gras. Material für Bogen, Speer, Sichel, Handschaufel, Machete und Pfeile. Im Schrank einlagerbar.";
      else if (type === "grassTuft") desc = "Mit Sichel (9) oder Machete (Q) aus hohem Gras geschnitten. Befiederung für Pfeile und Material für den Bogen. Im Schrank einlagerbar.";
      else if (type === "arrow") desc = "Pfeil für den Bogen (Taste 7, E gedrückt halten zum Zielen in Egoperspektive, Loslassen schießt). Herstellen aus 1 Ast, 1 Stein und 1 Grasbüschel ergibt 3 Pfeile. Im Schrank einlagerbar.";
      else if (type === "meat") desc = "Rohes Fleisch von der Jagd mit Bogen oder Speer, mit dem Messer aus der Beute zerlegt. Am Lagerfeuer wird daraus ein Braten, im Räucherofen besonders sättigendes geräuchertes Fleisch. Essen gegen Hunger. Im Schrank einlagerbar.";
      else if (type === "rope") desc = "Aus 4 Grasbüscheln oder 3 Schilf gedreht. Klettere in eine Baumkrone und binde es dort mit G fest: Am Seil geht es schnell hinauf und noch schneller hinunter. Auch für Leiter und Brunnen. Im Schrank einlagerbar.";
      else if (type === "ladder") desc = "Gut fünf Meter lang. An einen Baum oder eine Felswand anlehnen, dann steigst du doppelt so schnell hinauf, sicher und fast ohne Anstrengung. Ist der Fels höher, setzt du oben mit G die nächste Leiter an. Mit G am Fuß nimmst du sie wieder mit. Im Schrank einlagerbar.";
      else if (type === "pan") desc = "Eiserne Bratpfanne. Am Lagerfeuer (E) brätst du darin Fisch, Fleisch, Krebse und Froschschenkel, immer zwei auf einmal, oder kochst eine Inselpfanne aus Fisch, Fleisch und Steinpilz. Macht satter als am Stock gegrillt. Die Pfanne wird nicht verbraucht; eine neue machst du in der Schmiede aus 1 Eisenbarren und 1 Ast.";
      else if (InselAdventure.CookRules.isCooked(type)) desc = (InselAdventure.CookRules.needsPan(type) ? "In der Pfanne am Lagerfeuer gemacht." : "Am Stock über dem Lagerfeuer gegrillt.") + " Macht deutlich satter als roh und gibt Kraft (Hunger +" + InselAdventure.CookRules.hunger(type) + "). Im Schrank einlagerbar.";
      else if (type === "smokedFish") desc = "Im Räucherofen über Holz- oder Holzkohlerauch geräuchert. Macht deutlich satter als roher Fisch und hält als Vorrat im Schrank. Essen gegen Hunger.";
      else if (type === "smokedMeat") desc = "Im Räucherofen über Holz- oder Holzkohlerauch geräuchert. Macht deutlich satter als rohes Fleisch und hält als Vorrat im Schrank. Essen gegen Hunger.";
      else if (type === "smokedCrab") desc = "Im Räucherofen über Holz- oder Holzkohlerauch geräuchert. Macht deutlich satter als roher Krebs und hält als Vorrat im Schrank. Essen gegen Hunger.";
      else if (type === "fishTrap") desc = "Geflochtene Reuse aus Ästen und Schilf. Im Flachwasser von Meer, Fluss oder See auslegen — sie fängt von selbst Fische (im Meer auch Krebse), Schwimmer und Stange markieren die Stelle. Mit E leeren, mit G reparieren oder wieder einpacken. Im Schrank einlagerbar.";
      else if (type === "salt") desc = "Aus Meerwasser in der Salzsiedepfanne eingekocht. Mit 1 Salz salzt du 2 Fische oder 2-mal Fleisch — gesalzen macht es deutlich satter als roh und hält als Vorrat im Schrank. Im Schrank einlagerbar.";
      else if (type === "saltedFish") desc = "Mit Salz haltbar gemacht. Macht deutlich satter als roher Fisch und hält als Vorrat im Schrank — macht aber durstig. Essen gegen Hunger.";
      else if (type === "saltedMeat") desc = "Mit Salz haltbar gemacht. Macht deutlich satter als rohes Fleisch und hält als Vorrat im Schrank — macht aber durstig. Essen gegen Hunger.";
      else if (type === "coal") desc = "Seltenes Bonusmaterial aus Felsen und Felswänden. Schwarze Kohle — Brennstoff für Schmelzofen und Schmiede. Im Schrank einlagerbar.";
      else if (type === "brick") desc = "Im Schmelzofen aus Lehm gebrannt (2 Lehm + 1 Holz, Holzkohle oder Kohle = 2 Ziegel, mit Holzkohle 3). Baustoff für Fundamente und Wände aus Stein (Taste B, Bauen). Im Schrank einlagerbar.";
      else if (type === "charcoal") desc = "In der Köhlerei aus Holz verkohlt (3 Holz = 2 Holzkohle). Heißer Brennstoff: im Schmelzofen gibt er einen Ziegel mehr, in der Schmiede schmilzt er Erz. Im Schrank einlagerbar.";
      else if (type === "ironBar") desc = "In der Schmiede aus 2 Eisenerz geschmolzen. Mit einem Kupferbarren schmiedest du daraus 4 Metallteile. Im Schrank einlagerbar.";
      else if (type === "copperBar") desc = "In der Schmiede aus 2 Kupfererz geschmolzen. Mit einem Eisenbarren schmiedest du daraus 4 Metallteile. Im Schrank einlagerbar.";
      else if (type === "metalParts") desc = "Am Amboss der Schmiede aus Eisen- und Kupferbarren geschmiedet (ergibt 4). Beschläge für Türen, Böden und Treppen aus Stein (Taste B, Bauen). Im Schrank einlagerbar.";
      else if (type === "quartz") desc = "Seltenes Bonusmaterial aus Felsen und Felswänden. Ein klarer Quarzkristall. Im Schrank einlagerbar.";
      else if (type === "ironOre") desc = "Seltenes Bonusmaterial aus Felsen und Felswänden. Rostrotes Eisenerz. Im Schrank einlagerbar.";
      else if (type === "copperOre") desc = "Seltenes Bonusmaterial aus Felsen und Felswänden. Kupfererz mit grünen Adern. Im Schrank einlagerbar.";
      else if (type === "sulfur") desc = "Seltenes Bonusmaterial aus Felsen und Felswänden. Gelber Schwefel, riecht nach faulen Eiern. Im Schrank einlagerbar.";
      else if (type === "goldNugget") desc = "Sehr seltenes Bonusmaterial aus Felsen und Felswänden. Ein echter Goldklumpen! Im Schrank einlagerbar.";
      else if (isTreeFruit(type)) desc = "Vom " + InselAdventure.PitRules.fruitInfo(type).treeLabel + ". Essen gegen Hunger" + (InselAdventure.Catalogs.treeFruit[type].thirst > 0 ? " und etwas Durst" : "") +
        " — oder in ein Loch einsetzen, dann wächst dein eigener. Im Schrank einlagerbar.";
      else if (food) desc = "Essen gegen Hunger" +
        (type === "coconut" ? " und Durst" : "") + ". Im Schrank einlagerbar.";
      else desc = "Baumaterial für Werkzeuge und Bauwerke. Im Schrank einlagerbar.";
      return {
        name: item.plural, count: String(S.inv[type] || 0), owned: true,
        desc: desc,
        action: food ? "Essen" : type === "ladder" ? (S.inv.ladder > 0 ? "Anlehnen" : "Herstellen") : type === "rope" ? "Herstellen" : type === "brick" ? "Ziegel brennen" : type === "charcoal" ? "Holzkohle machen" : ["ironBar", "copperBar", "metalParts"].indexOf(type) >= 0 ? "Zur Schmiede" : type === "pan" ? (S.inv.pan > 0 ? "" : "Zur Schmiede") : type === "sleepMat" ? (S.inv.sleepMat > 0 ? "Auslegen" : "Herstellen") : type === "fishTrap" ? (S.inv.fishTrap > 0 ? "Im Flachwasser auslegen" : "Herstellen") : type === "salt" ? "Fisch / Fleisch salzen" : type === "torch" ? (S.inv.torch > 0 ? "Anzünden (T)" : "Herstellen") : type === "arrow" ? "Pfeile herstellen" : (type === "flyAgaric" ? "Nicht essen — giftig!" : ""),
        actionKind: food ? "eat" : type === "ladder" ? (S.inv.ladder > 0 ? "leanLadder" : "craftTrap") : type === "rope" ? "craftTrap" : ["brick", "charcoal", "ironBar", "copperBar", "metalParts", "salt"].indexOf(type) >= 0 ? "craftBrick" : type === "pan" && !(S.inv.pan > 0) ? "craftBrick" : type === "sleepMat" ? (S.inv.sleepMat > 0 ? "layMat" : "craftMat") : type === "fishTrap" ? (S.inv.fishTrap > 0 ? "placeTrap" : "craftTrap") : type === "torch" ? (S.inv.torch > 0 ? "lightTorch" : "craftTorch") : type === "arrow" ? "craftArrow" : "none"
      };
    }
    function refreshInventoryPanel(force) {
      if (!S.inventoryOpen) return;
      var visible = InselAdventure.ItemCatalog.visible(knownItems(), invTab);
      if (visible.indexOf(invSelected) < 0) invSelected = visible[0] || "coconut";
      var sig = invTab + "|" + visible.map(function (type) {
        return type + ":" + invItemInfo(type).count;
      }).join(",") + "|" + S.tools.equipped + "|" + invSelected;
      if (!force && sig === invSignature) return;
      invSignature = sig;
      var tabsWrap = $("invTabs");
      tabsWrap.innerHTML = "";
      InselAdventure.ItemCatalog.CATEGORIES.forEach(function (cat) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "invTab" + (cat.id === invTab ? " active" : "");
        b.textContent = cat.label;
        b.setAttribute("role", "tab");
        b.setAttribute("aria-selected", cat.id === invTab ? "true" : "false");
        b.addEventListener("click", function () {
          invTab = cat.id;
          refreshInventoryPanel(true);
        });
        tabsWrap.appendChild(b);
      });
      var grid = $("invGrid");
      grid.innerHTML = "";
      invSlotEls = {};
      visible.forEach(function (type) {
        var info = invItemInfo(type);
        var b = document.createElement("button");
        b.type = "button";
        b.className = "invSlot" + (type === invSelected ? " selected" : "") +
          (info.owned ? "" : " notOwned");
        b.id = "inv-" + type;
        b.innerHTML = ICONS[type] + '<span class="cnt">' + info.count + "</span>";
        b.title = info.name;
        b.setAttribute("aria-label", info.name + ": " + info.count);
        b.addEventListener("click", function () {
          invSelected = type;
          refreshInventoryPanel(true);
        });
        grid.appendChild(b);
        invSlotEls[type] = b;
      });
      for (var i = visible.length; i < INV_SLOTS; i++) {
        var empty = document.createElement("div");
        empty.className = "invSlot empty";
        empty.setAttribute("aria-hidden", "true");
        grid.appendChild(empty);
      }
      var sel = invItemInfo(invSelected);
      var detail = $("invDetail");
      detail.innerHTML = '<span class="dIcon">' + ICONS[invSelected] + "</span>" +
        '<span class="dText"><b>' + sel.name + " · " + sel.count + "</b><span>" +
        sel.desc + "</span></span>";
      if (sel.action) {
        var act = document.createElement("button");
        act.type = "button";
        act.id = "invAction";
        act.textContent = sel.action;
        act.disabled = sel.actionKind === "none" ||
          (sel.actionKind === "eat" && S.inv[invSelected] <= 0);
        act.addEventListener("click", function () { inventoryAction(invSelected); });
        detail.appendChild(act);
      }
    }
    function inventoryAction(type) {
      initAudio();
      var kind = invItemInfo(type).actionKind;
      if (kind === "eat") { game.gathering.eat(type); refreshInventoryPanel(true); }
      else if (kind === "equip") { equipTool(type, true); refreshInventoryPanel(true); }
      else if (kind === "vessel") { game.drinking.vesselAction(); refreshInventoryPanel(true); }
      else if (kind === "layMat") { game.dialogs.toggleInventory(false); game.treeWork.layMat(); }
      else if (kind === "craftMat") { game.dialogs.toggleInventory(false); game.buildMenu.openBuildTab("furniture"); }
      else if (kind === "craftTool") { game.dialogs.toggleInventory(false); game.buildMenu.openBuildTab("tools"); }
      else if (kind === "craftVessel") { game.dialogs.toggleInventory(false); game.buildMenu.openBuildTab("supplies"); }
      else if (kind === "lightTorch") { game.dialogs.toggleInventory(false); game.finds.toggleTorch(); }
      else if (kind === "craftTorch") { game.dialogs.toggleInventory(false); game.buildMenu.openBuildTab("supplies"); }
      else if (kind === "craftArrow") { game.dialogs.toggleInventory(false); game.buildMenu.openBuildTab("supplies"); }
      else if (kind === "craftBrick") { game.dialogs.toggleInventory(false); game.buildMenu.openBuildTab("supplies"); }
      else if (kind === "placeTrap") { game.dialogs.toggleInventory(false); home.placeFishTrap(); }
      else if (kind === "leanLadder") {
        game.dialogs.toggleInventory(false);
        var leanTree = S.nearTree, leanSpot = leanTree && game.climbing.treeClimbSpot(leanTree);
        if (leanSpot && !leanSpot.surface.gear && game.climbing.ladderPlace(leanTree, leanSpot.surface.trunk)) game.climbing.leanLadder(leanTree, leanSpot.surface.trunk);
        else {
          var leanWall = leanTree ? null : game.climbing.climbSpot();
          if (!leanWall || leanWall.down || leanWall.surface.ladder || !game.climbing.leanOnRock(leanWall)) {
            game.hud.toast("Stell dich dafür vor einen Baum oder eine Felswand, an der noch keine Leiter lehnt."); sfx.denied();
          }
        }
      }
      else if (kind === "craftTrap") { game.dialogs.toggleInventory(false); game.buildMenu.openBuildTab("supplies"); }
    }

    return {
      ICONS, refreshToolBelt, knownItems, discoverItem, gainRare,
      get invSignature() { return invSignature; }, set invSignature(value) { invSignature = value; }, get invSlotEls() { return invSlotEls; },
      refreshInventoryPanel
    };
  }

  InselAdventure.InventoryPanel = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.InventoryPanel;
})(typeof window !== "undefined" ? window : globalThis);
