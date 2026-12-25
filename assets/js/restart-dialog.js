/**
 * Insel Adventure - the question before a new game.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      showLoading, hideLoading, loadStep, S, initAudio, closeOtherDialogs, dialogsChanged, toast, resetGame, saving
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    /* ================= Restart =================
       The restart button sits at the top right. It always asks for
       confirmation first; cancelling leaves the running game untouched. */
    var restartDialogOpen = false;
    function openRestartDialog() {
      /* Restarting would delete the save or desync the shared world;
         in multiplayer, leave the room first. */
      if (game.session && game.session.mp && game.session.mp.role) {
        toast(game.session.mp.role === "guest"
          ? "Als Gast kannst du nicht neu starten — dein eigener Spielstand bleibt, wie er ist. Trenne die Verbindung im Multiplayer-Dialog, um zurückzukehren."
          : "Im Multiplayer kannst du nicht neu starten. Beende zuerst das Multiplayer-Spiel im Multiplayer-Dialog.");
        return;
      }
      /* Show the confirmation first: closing the other dialogs must never
         be able to keep it from appearing. */
      restartDialogOpen = true;
      $("restartOverlay").classList.add("open");
      closeOtherDialogs("restart");
      dialogsChanged();
      $("btnRestartCancel").focus();
    }
    function closeRestartDialog() {
      restartDialogOpen = false;
      $("restartOverlay").classList.remove("open");
      dialogsChanged();
    }
    async function confirmRestart() {
      closeRestartDialog();
      saving.clearSave();
      showLoading(35, "Neue Insel wird aufgebaut …");
      await loadStep(55, "Alles wird zurückgesetzt …");
      resetGame();
      await loadStep(100, "Bereit!");
      hideLoading();
      S.mode = "playing";
      document.body.classList.remove("menuOpen");
      $("menuOverlay").classList.remove("open");
      $("endOverlay").classList.remove("open");
      saving.refreshSaveMenu(null);
      saving.saveGame("action");
      toast("Neuer Versuch. Die Kokosnuss wartet schon — und deine Axt ist am Gürtel.");
      saving.flashSaveNote("Spielstand gelöscht");
    }
    $("btnRestart").addEventListener("click", function () { openRestartDialog(); initAudio(); });
    $("btnRestartCancel").addEventListener("click", closeRestartDialog);
    $("btnRestartConfirm").addEventListener("click", confirmRestart);
    $("restartOverlay").addEventListener("click", function (e) {
      if (e.target === $("restartOverlay")) closeRestartDialog();
    });

    return {
      get restartDialogOpen() { return restartDialogOpen; }, openRestartDialog, closeRestartDialog
    };
  }

  InselAdventure.RestartDialog = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.RestartDialog;
})(typeof window !== "undefined" ? window : globalThis);
