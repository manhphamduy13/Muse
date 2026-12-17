!macro NSIS_HOOK_POSTINSTALL
  ; Tauri's generated association omits quotes around the executable path.
  ; Muse is installed below Program Files, so Windows may otherwise parse the
  ; command as C:\Program.exe and fail to show the app when a .muse file opens.
  WriteRegStr HKLM "Software\Classes\Muse Workspace\shell\open\command" "" '$\"$INSTDIR\muse.exe$\" $\"%1$\"'
!macroend
