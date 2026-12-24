// Starts the game. For about a minute after publishing, some files can be new and others missing, so if it fails to load, wait and reload.
import("/game/main.js").then(() => { try { sessionStorage.removeItem("ss-tries"); } catch {} }, (error) => {
  let tries = 9;
  try { tries = Number(sessionStorage.getItem("ss-tries") || 0); sessionStorage.setItem("ss-tries", tries + 1); } catch {}
  document.getElementById("lead").textContent = tries < 6 ? "One moment, getting the paper out." : "The game didn't load. Please try again in a few minutes.";
  if (tries < 6) setTimeout(() => location.reload(), 2000 + tries * 3000);
  console.error(error);
});
