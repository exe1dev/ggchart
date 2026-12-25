; Installazione per Windows, costruibile anche da Linux o Mac (makensis, senza wine):
;   npm run build && npx electron-builder --win dir && makensis -DVERSIONE=0.1.0 installazione/windows.nsi
; Per il solo utente, senza chiedere i permessi di amministratore.
Unicode true
ManifestDPIAware true
!include "MUI2.nsh"
!include "FileFunc.nsh"
!cd ".."
!define CHIAVE "Software\Microsoft\Windows\CurrentVersion\Uninstall\GG Chart"

Name "GG Chart"
OutFile "pacchetti/GG-Chart-${VERSIONE}-Installazione-Windows.exe"
InstallDir "$LOCALAPPDATA\Programs\GG Chart"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "GG Chart ${VERSIONE}"
VIProductVersion "${VERSIONE}.0"
VIAddVersionKey "ProductName" "GG Chart"
VIAddVersionKey "FileDescription" "Installazione di GG Chart"
VIAddVersionKey "FileVersion" "${VERSIONE}"
VIAddVersionKey "LegalCopyright" "GG Tracker"

!define MUI_ICON "installazione/icona.ico"
!define MUI_UNICON "installazione/icona.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\GG Chart.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Apri GG Chart"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Italian"

; con l'app aperta i file sono occupati: si aspetta che l'utente la chiuda
!macro CHIUSA
  riprova:
  IfFileExists "$INSTDIR\GG Chart.exe" 0 libera
  ClearErrors
  FileOpen $0 "$INSTDIR\GG Chart.exe" a
  IfErrors 0 chiudi
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "GG Chart è aperta. Chiudila e premi Riprova." /SD IDCANCEL IDRETRY riprova
  Abort
  chiudi:
  FileClose $0
  libera:
!macroend

Section
  !insertmacro CHIUSA
  ; resti di una versione precedente: solo i file del programma, i dati dell'utente stanno altrove
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  SetOutPath "$INSTDIR"
  File /r "pacchetti/win-unpacked/*.*"
  WriteUninstaller "$INSTDIR\Disinstalla GG Chart.exe"
  CreateShortCut "$SMPROGRAMS\GG Chart.lnk" "$INSTDIR\GG Chart.exe"
  CreateShortCut "$DESKTOP\GG Chart.lnk" "$INSTDIR\GG Chart.exe"
  WriteRegStr HKCU "${CHIAVE}" "DisplayName" "GG Chart"
  WriteRegStr HKCU "${CHIAVE}" "DisplayVersion" "${VERSIONE}"
  WriteRegStr HKCU "${CHIAVE}" "Publisher" "GG Tracker"
  WriteRegStr HKCU "${CHIAVE}" "DisplayIcon" "$INSTDIR\GG Chart.exe"
  WriteRegStr HKCU "${CHIAVE}" "UninstallString" '"$INSTDIR\Disinstalla GG Chart.exe"'
  WriteRegDWORD HKCU "${CHIAVE}" "NoModify" 1
  WriteRegDWORD HKCU "${CHIAVE}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${CHIAVE}" "EstimatedSize" $0
  ; i link ggchart:// aprono l'app
  WriteRegStr HKCU "Software\Classes\ggchart" "" "URL:GG Chart"
  WriteRegStr HKCU "Software\Classes\ggchart" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\ggchart\shell\open\command" "" '"$INSTDIR\GG Chart.exe" "%1"'
SectionEnd

; trade, disegni e impostazioni restano: chi reinstalla li ritrova
Section "Uninstall"
  !insertmacro CHIUSA
  Delete "$SMPROGRAMS\GG Chart.lnk"
  Delete "$DESKTOP\GG Chart.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Classes\ggchart"
  DeleteRegKey HKCU "${CHIAVE}"
SectionEnd
