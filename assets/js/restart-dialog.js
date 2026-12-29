/**
 * Insel Adventure - the question before a new game.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            showLoading, hideLoading, loadStep, S, initAudio, closeOtherDialogs, dialogsChanged, toast, resetGame, saving
        } = game;
        const $ = function (id) {
            return document.getElementById(id);
        };

        /* ================= Restart =================
           The restart button sits at the top right. It always asks for
           confirmation first; cancelling leaves the running game untouched. */
        let restartDialogOpen = false;
        function openRestartDialog() {
            /* Restarting would delete the save or desync the shared world;
               in multiplayer, leave the room first. */
            if (game.session && game.session.mp && game.session.mp.role) {
                toast(game.session.mp.role === "guest"
                    ? phrase("restartDialog.guestCantRestartOwn")
                    : phrase("restartDialog.cantRestartMultiplayerEnd"));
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
            showLoading(35, phrase("restartDialog.buildingNewIsland"));
            await loadStep(55, phrase("restartDialog.resettingEverything"));
            resetGame();
            await loadStep(100, phrase("restartDialog.ready"));
            hideLoading();
            S.mode = "playing";
            document.body.classList.remove("menuOpen");
            $("menuOverlay").classList.remove("open");
            $("endOverlay").classList.remove("open");
            saving.refreshSaveMenu(null);
            saving.saveGame("action");
            toast(phrase("restartDialog.freshStartCoconutAlready"));
            saving.flashSaveNote(phrase("restartDialog.savedGameDeleted"));
        }
        $("btnRestart").addEventListener("click", function () {
            openRestartDialog(); initAudio();
        });
        $("btnRestartCancel").addEventListener("click", closeRestartDialog);
        $("btnRestartConfirm").addEventListener("click", confirmRestart);
        $("restartOverlay").addEventListener("click", function (e) {
            if (e.target === $("restartOverlay")) {
                closeRestartDialog();
            }
        });

        return {
            get restartDialogOpen() {
                return restartDialogOpen;
            }, openRestartDialog, closeRestartDialog
        };
    }

    InselAdventure.RestartDialog = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.RestartDialog;
    }
})(typeof window !== "undefined" ? window : globalThis);
