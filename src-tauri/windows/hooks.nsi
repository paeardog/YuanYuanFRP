; Custom NSIS hooks for the YuanYuanFRP installer.
;
; The Tauri template creates the shortcuts, Start Menu entry and uninstall
; registration. This file drops the stock welcome page so the installer opens
; with the language picker and then the install-mode page, adds the Windows
; Security exclusions and cleans the managed frpc binary on uninstall.

; Assets used by this file. Resolved here because ${__FILEDIR__} inside a
; macro body expands to the file that inserts the macro, not this one.
!define YY_INSTALLER_DIR "${__FILEDIR__}\installer"

; ---------------------------------------------------------------------------
; No welcome page
; ---------------------------------------------------------------------------

; Always offer the language picker on interactive runs instead of only the
; first time; silent and passive runs still skip it.
!define MUI_LANGDLL_ALWAYSSHOW
; The picker shows before a language is chosen, so keep its text bilingual.
!define MUI_LANGDLL_WINDOWTITLE "YuanYuanFRP"
!define MUI_LANGDLL_INFO "选择安装语言 / Select installation language"

!macroundef MUI_PAGE_WELCOME

!macro MUI_PAGE_WELCOME
  !undef /noerrors MUI_PAGE_CUSTOMFUNCTION_PRE
!macroend

Var YYEnvAppData
Var YYDefenderPath
Var YYLegacyDefenderPath
; Set by the options page in the custom installer template (1 = add exclusions).
Var YYDefenderOpt

; ---------------------------------------------------------------------------
; Windows Security exclusions
; ---------------------------------------------------------------------------

!macro NSIS_HOOK_POSTINSTALL
  ${IfNot} ${Silent}
  ${AndIf} $PassiveMode <> 1
  ${AndIf} $UpdateMode <> 1
  ${AndIf} $YYDefenderOpt = 1
    InitPluginsDir
    File /oname=$PLUGINSDIR\yyfrp-defender.ps1 "${YY_INSTALLER_DIR}\defender.ps1"
    ; frpc lives in the per-user data directory, which is not $INSTDIR.
    ReadEnvStr $YYEnvAppData "APPDATA"
    StrCpy $YYDefenderPath "$YYEnvAppData\YuanYuanFRP\bin"
    DetailPrint "正在将安装目录与 frpc 目录添加到 Windows 安全中心排除项..."
    ; Sysnative addresses 64-bit PowerShell from the 32-bit installer stub;
    ; the Defender module is only available there.
    nsExec::ExecToStack '"$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\yyfrp-defender.ps1" -Mode Add -TargetPath "$INSTDIR|$YYDefenderPath"'
    Pop $0
    Pop $1
    ${If} $0 == 0
      DetailPrint "已添加 Windows 安全中心排除项。"
    ${Else}
      DetailPrint "未添加 Windows 安全中心排除项（已取消授权或当前环境不支持），不影响使用。"
    ${EndIf}
    Delete "$PLUGINSDIR\yyfrp-defender.ps1"
  ${EndIf}
!macroend

!macro YY_REMOVE_FRPC DIRECTORY
  StrCpy $0 "${DIRECTORY}"
  System::Call 'kernel32::GetFileAttributesW(w r0) i.r1'
  ${If} $1 <> -1
    ; Preserve junctions and directory symlinks that belong to the user.
    IntOp $1 $1 & 0x400
    ${If} $1 = 0
      ${If} ${FileExists} "$0\frpc.exe"
        ClearErrors
        Delete "$0\frpc.exe"
        ${If} ${Errors}
          DetailPrint "无法删除托管的 frpc 文件 $0\frpc.exe。"
          SetErrorLevel 2
        ${Else}
          RMDir "$0"
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ${IfNot} ${Silent}
  ${AndIf} $PassiveMode <> 1
  ${AndIf} $UpdateMode <> 1
    InitPluginsDir
    File /oname=$PLUGINSDIR\yyfrp-defender.ps1 "${YY_INSTALLER_DIR}\defender.ps1"
    ReadEnvStr $YYEnvAppData "APPDATA"
    StrCpy $YYDefenderPath "$YYEnvAppData\YuanYuanFRP\bin"
    StrCpy $YYLegacyDefenderPath "$YYEnvAppData\${BUNDLEID}\bin"
    DetailPrint "正在移除 Windows 安全中心排除项..."
    nsExec::ExecToStack '"$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\yyfrp-defender.ps1" -Mode Remove -TargetPath "$INSTDIR|$YYDefenderPath|$YYLegacyDefenderPath"'
    Pop $0
    Pop $1
    Delete "$PLUGINSDIR\yyfrp-defender.ps1"
  ${EndIf}

  ; Older builds kept frpc in the install directory; remove those copies.
  ${If} $UpdateMode <> 1
    !insertmacro YY_REMOVE_FRPC "$INSTDIR\bin"
    !insertmacro YY_REMOVE_FRPC "$INSTDIR\frpc"
    RMDir "$INSTDIR"
  ${EndIf}

  ; The stock uninstaller removes $APPDATA\${BUNDLEID} (cn.yuanyuan.frp) and
  ; $LOCALAPPDATA\${BUNDLEID} when "Delete app data" is checked. The app's
  ; data folder now lives in $APPDATA\YuanYuanFRP, so remove it here as well;
  ; the old bundle-id folder and legacy leftovers are still cleaned up, since
  ; migration copies data to the new location without removing the source.
  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
    SetShellVarContext current
    RmDir /r "$APPDATA\YuanYuanFRP"
    RmDir /r "$APPDATA\${BUNDLEID}"
    ${If} ${FileExists} "$APPDATA\YuanYuanFRP\*.*"
    ${OrIf} ${FileExists} "$APPDATA\${BUNDLEID}\*.*"
    ${OrIf} ${FileExists} "$LOCALAPPDATA\${BUNDLEID}\*.*"
      DetailPrint "部分 YuanYuanFRP 应用数据未能删除。"
      SetErrorLevel 2
    ${EndIf}
  ${EndIf}
!macroend