# KitchenKeeper's start window. Based on electron-builder's portable.nsi (MIT).
# The app is one .exe that unpacks itself before it can start. This window opens first, shows how far
# the unpacking is, and stays until KitchenKeeper says that the library is on screen.
!include "common.nsh"
!include "WinMessages.nsh"

CRCCheck off
WindowIcon Off
AutoCloseWindow True
ManifestDPIAware true
Caption "KitchenKeeper"
RequestExecutionLevel ${REQUEST_EXECUTION_LEVEL}

!define WIDTH 520
!define HEIGHT 300
!define LEFT 48
!define BAR_TOP 218
!define BAR_WIDTH 424
!define BAR_HEIGHT 4
!define PIECE 110 # length of the moving piece while there is nothing to measure

Var Dpi
Var Status  # text above the bar
Var Bar     # colored part of the bar
Var Percent
Var Move
Var Process
Var ExitCode

# OUT = VALUE in pixels of this display
!macro Px OUT VALUE
  System::Call 'kernel32::MulDiv(i ${VALUE}, i $Dpi, i 96) i .s'
  Pop ${OUT}
!macroend
!define Px "!insertmacro Px"

!macro Child OUT TEXT X Y W H
  ${Px} $R1 ${X}
  ${Px} $R2 ${Y}
  ${Px} $R3 ${W}
  ${Px} $R4 ${H}
  System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "${TEXT}", i 0x54000000, i R1, i R2, i R3, i R4, p $HWNDPARENT, p 0, p 0, p 0) p .s'
  Pop ${OUT}
!macroend

!macro Background SCALE
  File "/oname=$PLUGINSDIR\splash.bmp" "@SPLASH_DIR@\splash-${SCALE}.bmp"
!macroend

Page instfiles "" showSplash
Function .onInit
  !insertmacro check64BitAndSetRegView
  StrCpy $INSTDIR "$TEMP\${UNPACK_DIR_NAME}"

  # Only one start at a time may use the unpacked files. A second start waits here without a window
  # until KitchenKeeper is running, opens that one and leaves its files alone.
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "KitchenKeeper-files-${UNPACK_DIR_NAME}") p .r8'
  ${Do}
    System::Call 'kernel32::WaitForSingleObject(p r8, i 100) i .r6'
    ${If} $6 <> 258 # not a timeout: the files are ours
      ${ExitDo}
    ${EndIf}
    System::Call 'kernel32::OpenMutexW(i 0x100000, i 0, w "KitchenKeeper-open-${UNPACK_DIR_NAME}") p .r9'
    ${If} $9 <> 0
      System::Call 'kernel32::CloseHandle(p r9)'
      ${StdUtils.GetAllParameters} $R0 0
      System::Call 'user32::AllowSetForegroundWindow(i -1)'
      ClearErrors
      Exec '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" $R0'
      ${IfNot} ${Errors}
        Quit
      ${EndIf}
    ${EndIf}
  ${Loop}
  InitPluginsDir
FunctionEnd

Function showSplash
  System::Call 'user32::GetDpiForSystem() i .s'
  Pop $Dpi
  ${If} $Dpi == "error"
  ${OrIf} $Dpi < 96
    StrCpy $Dpi 96
  ${EndIf}

  ${If} $Dpi < 109
    !insertmacro Background 100
  ${ElseIf} $Dpi < 133
    !insertmacro Background 125
  ${ElseIf} $Dpi < 169
    !insertmacro Background 150
  ${Else}
    !insertmacro Background 200
  ${EndIf}

  # Hide everything a normal setup window has.
  StrCpy $0 0
  ${Do}
    FindWindow $0 "" "" $HWNDPARENT $0
    ${If} $0 = 0
      ${ExitDo}
    ${EndIf}
    ShowWindow $0 ${SW_HIDE}
  ${Loop}
  # The page with the usual progress bar is shown again after this function, so it is moved out of the window.
  FindWindow $0 "#32770" "" $HWNDPARENT
  System::Call 'user32::SetWindowPos(p r0, p 0, i -5000, i 0, i 0, i 0, i 0x14)'

  # A plain window without a frame, in the middle of the screen.
  System::Call 'user32::SetWindowLongW(p $HWNDPARENT, i -16, i 0x820A0000)'
  ${Px} $R3 ${WIDTH}
  ${Px} $R4 ${HEIGHT}
  System::Call 'user32::GetSystemMetrics(i 0) i .R1'
  System::Call 'user32::GetSystemMetrics(i 1) i .R2'
  IntOp $R1 $R1 - $R3
  IntOp $R1 $R1 / 2
  IntOp $R2 $R2 - $R4
  IntOp $R2 $R2 / 2
  System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i R1, i R2, i R3, i R4, i 0x34)'

  CreateFont $1 "Segoe UI" 9 400

  !insertmacro Child $0 "Version ${VERSION}" 201 143 200 20
  SendMessage $0 ${WM_SETFONT} $1 1
  SetCtlColors $0 0x5B6B68 0xFFFFFF

  !insertmacro Child $Status "Starting KitchenKeeper..." ${LEFT} 192 ${BAR_WIDTH} 20
  SendMessage $Status ${WM_SETFONT} $1 1
  SetCtlColors $Status 0x1F2D2B 0xFFFFFF

  !insertmacro Child $Bar "" ${LEFT} ${BAR_TOP} 0 ${BAR_HEIGHT}
  SetCtlColors $Bar "" 0x0B7A70
  !insertmacro Child $0 "" ${LEFT} ${BAR_TOP} ${BAR_WIDTH} ${BAR_HEIGHT}
  SetCtlColors $0 "" 0xDFE9E7

  # The picture goes behind the texts.
  ${Px} $R3 ${WIDTH}
  ${Px} $R4 ${HEIGHT}
  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\splash.bmp", i 0, i R3, i R4, i 0x10) p .R5'
  System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "", i 0x5400000E, i 0, i 0, i R3, i R4, p $HWNDPARENT, p 0, p 0, p 0) p .R6'
  SendMessage $R6 ${STM_SETIMAGE} 0 $R5
  System::Call 'user32::SetWindowPos(p R6, p 1, i 0, i 0, i 0, i 0, i 0x13)'
FunctionEnd

# Draws the colored part from $R1 with length $R3 (at 100% scale).
Function drawBar
  ${Px} $R1 $R1
  ${Px} $R3 $R3
  ${Px} $R2 ${BAR_TOP}
  ${Px} $R4 ${BAR_HEIGHT}
  System::Call 'user32::SetWindowPos(p $Bar, p 0, i R1, i R2, i R3, i R4, i 0x14)'
FunctionEnd

Function onUnpack
  Pop $R8 # done
  Pop $R9 # total
  System::Int64Op $R8 * 100
  Pop $R8
  System::Int64Op $R8 / $R9
  Pop $R8
  ${If} $R8 != $Percent
    StrCpy $Percent $R8
    SendMessage $Status ${WM_SETTEXT} 0 "STR:Unpacking KitchenKeeper, $Percent%"
    StrCpy $R1 ${LEFT}
    IntOp $R3 ${BAR_WIDTH} * $Percent
    IntOp $R3 $R3 / 100
    Call drawBar
  ${EndIf}
FunctionEnd

# One step of the moving piece. It enters at the left and leaves at the right.
Function moveBar
  IntOp $Move $Move + 7
  IntOp $0 ${BAR_WIDTH} + ${PIECE}
  ${If} $Move > $0
    StrCpy $Move 0
  ${EndIf}
  IntOp $R1 $Move - ${PIECE}
  StrCpy $R3 $Move
  ${If} $R1 < 0
    StrCpy $R1 0
  ${EndIf}
  ${If} $R3 > ${BAR_WIDTH}
    StrCpy $R3 ${BAR_WIDTH}
  ${EndIf}
  IntOp $R3 $R3 - $R1
  IntOp $R1 $R1 + ${LEFT}
  Call drawBar
FunctionEnd

Section
  SendMessage $HWNDPARENT ${WM_SETTEXT} 0 "STR:KitchenKeeper" # instead of "KitchenKeeper: Installing"
  RMDir /r $INSTDIR

  !ifdef COMPRESS
    SetCompress off
  !endif
  File "/oname=$PLUGINSDIR\app-64.7z" "${APP_64}"
  !ifdef COMPRESS
    SetCompress "${COMPRESS}"
  !endif

  # Unpacked straight into place. The original script copies everything a second time.
  SetOutPath $INSTDIR
  StrCpy $Percent -1
  GetFunctionAddress $0 onUnpack
  Nsis7z::ExtractWithCallback "$PLUGINSDIR\app-64.7z" $0
  Delete "$PLUGINSDIR\app-64.7z"
  ${IfNot} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
  ${OrIfNot} ${FileExists} "$INSTDIR\resources\app.asar"
    HideWindow
    MessageBox MB_OK|MB_ICONEXCLAMATION "KitchenKeeper could not be unpacked. Please check that your drive has at least 1 GB of free space, then start KitchenKeeper again.$\n$\nYour recipes and KitchenKeeper data were not changed." /SD IDOK
    SetOutPath $EXEDIR
    RMDir /r $INSTDIR
    SetErrorLevel 1
    Quit
  ${EndIf}

  System::Call 'Kernel32::SetEnvironmentVariable(t, t)i ("PORTABLE_EXECUTABLE_DIR", "$EXEDIR").r0'
  System::Call 'Kernel32::SetEnvironmentVariable(t, t)i ("PORTABLE_EXECUTABLE_FILE", "$EXEPATH").r0'
  System::Call 'Kernel32::SetEnvironmentVariable(t, t)i ("PORTABLE_EXECUTABLE_APP_FILENAME", "${APP_FILENAME}").r0'
  # KitchenKeeper puts empty files here: "library" when it opens the library, "ready" when its window is shown.
  System::Call 'Kernel32::SetEnvironmentVariable(t, t)i ("KITCHENKEEPER_SPLASH_DIR", "$PLUGINSDIR").r0'
  ${StdUtils.GetAllParameters} $R0 0

  SendMessage $Status ${WM_SETTEXT} 0 "STR:Starting KitchenKeeper..."
  StrCpy $Move 0
  StrCpy $4 '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" $R0'
  System::Call '*(i 68, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0) p .r1'
  System::Call '*(p 0, p 0, i 0, i 0) p .r2'
  System::Call 'user32::AllowSetForegroundWindow(i -1)'
  System::Call 'kernel32::CreateProcessW(p 0, w r4, p 0, p 0, i 0, i 0, p 0, p 0, p r1, p r2) i .r3'
  ${If} $3 = 0
    HideWindow
    MessageBox MB_OK|MB_ICONEXCLAMATION "KitchenKeeper could not be started. A virus scanner may have blocked it." /SD IDOK
    SetOutPath $EXEDIR
    RMDir /r $INSTDIR
    SetErrorLevel 1
    Quit
  ${EndIf}
  System::Call '*$2(p .s)'
  Pop $Process
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "KitchenKeeper-open-${UNPACK_DIR_NAME}") p .r9'

  StrCpy $5 0
  StrCpy $7 0
  ${Do}
    System::Call 'kernel32::WaitForSingleObject(p $Process, i 25) i .r6'
    IntOp $5 $5 + 1
    ${If} $6 = 0            # closed already, for example because KitchenKeeper was open before
    ${OrIf} $5 > 4800       # never stay in the way for more than about two minutes
    ${OrIf} ${FileExists} "$PLUGINSDIR\ready"
      ${ExitDo}
    ${EndIf}
    ${If} $7 = 0
    ${AndIf} ${FileExists} "$PLUGINSDIR\library"
      StrCpy $7 1
      SendMessage $Status ${WM_SETTEXT} 0 "STR:Opening your library..."
    ${EndIf}
    Call moveBar
  ${Loop}
  HideWindow

  # Stay in the background until KitchenKeeper is closed, then remove the unpacked files.
  System::Call 'kernel32::WaitForSingleObject(p $Process, i -1)'
  System::Call 'kernel32::GetExitCodeProcess(p $Process, *i .s)'
  Pop $ExitCode
  SetErrorLevel $ExitCode
  System::Call 'kernel32::CloseHandle(p r9)'

  SetOutPath $EXEDIR
  RMDir /r $INSTDIR
SectionEnd