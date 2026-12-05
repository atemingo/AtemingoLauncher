!macro NSIS_HOOK_POSTUNINSTALL
  ; Sessiz modda (güncelleme dahil) hiçbir pencere açma ve verilere dokunma.
  IfSilent atemingo_end
  MessageBox MB_YESNO|MB_ICONQUESTION "ATEMINGO LAUNCHER profilleri, modları ve dünyaları da silinsin mi?$\n$\nEvet: tüm veriler silinir.$\nHayır: verileriniz korunur." IDYES atemingo_del
  Goto atemingo_end
  atemingo_del:
  RMDir /r "$APPDATA\AtemingoLauncher"
  atemingo_end:
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Güncelleme iki masaüstüne birden kısayol bırakabiliyordu: eski kurulumun kullanıcı
  ; masaüstündeki kopyası silinmeden yeni kurulum Genel (All Users) masaüstüne yazıyordu.
  ; Tek kısayol bırak; kullanıcı kısayolu tamamen silmişse yeniden oluşturma.
  StrCpy $R7 "$DESKTOP"            ; kurulumun kullandığı masaüstü (bağlama duyarlı)
  SetShellVarContext current
  StrCpy $R0 "$DESKTOP"            ; kullanıcı masaüstü
  SetShellVarContext all
  StrCpy $R8 "$DESKTOP"            ; genel masaüstü

  StrCpy $R9 0
  IfFileExists "$R0\${PRODUCTNAME}.lnk" 0 atemingo_desk_chk_common
    StrCpy $R9 1
  atemingo_desk_chk_common:
  IfFileExists "$R8\${PRODUCTNAME}.lnk" 0 atemingo_desk_dupes
    StrCpy $R9 1
  atemingo_desk_dupes:
  ; Kopyalarken oluşan "- Kısayol" / "- Shortcut" / "(1)" türevleri her iki masaüstünde silinir.
  Delete "$R0\${PRODUCTNAME} - Kısayol.lnk"
  Delete "$R0\${PRODUCTNAME} - Shortcut.lnk"
  Delete "$R0\${PRODUCTNAME} (1).lnk"
  Delete "$R8\${PRODUCTNAME} - Kısayol.lnk"
  Delete "$R8\${PRODUCTNAME} - Shortcut.lnk"
  Delete "$R8\${PRODUCTNAME} (1).lnk"

  StrCmp $R9 1 atemingo_desk_have
  Goto atemingo_desk_done
  atemingo_desk_have:
  StrCmp "$R7" "$R0" atemingo_desk_keep_user
    ; Genel kurulum: kullanıcı kopyasını sil, genel kopyayı doğru exe ve ikonla onar.
    Delete "$R0\${PRODUCTNAME}.lnk"
    IfFileExists "$R0\${PRODUCTNAME}.lnk" atemingo_desk_drop_common
      CreateShortCut "$R8\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe" "" "$INSTDIR\${MAINBINARYNAME}.exe" 0
      Goto atemingo_desk_done
    atemingo_desk_drop_common:
      ; Yetki yetmedi: yeni genel kopyayı kaldır, tek kısayol kullanıcı masaüstünde kalsın.
      Delete "$R8\${PRODUCTNAME}.lnk"
      Goto atemingo_desk_done
  atemingo_desk_keep_user:
    ; Kullanıcı kurulumu: genel kopyayı sil, kullanıcı kopyasını onar.
    Delete "$R8\${PRODUCTNAME}.lnk"
    IfFileExists "$R8\${PRODUCTNAME}.lnk" atemingo_desk_keep_user_done
      CreateShortCut "$R0\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe" "" "$INSTDIR\${MAINBINARYNAME}.exe" 0
    atemingo_desk_keep_user_done:
  atemingo_desk_done:
  ; Kurulumun önceki kabuk bağlamını geri yükle.
  StrCmp "$R7" "$R0" 0 atemingo_desk_ctx_all
    SetShellVarContext current
    Goto atemingo_desk_ctx_end
  atemingo_desk_ctx_all:
    SetShellVarContext all
  atemingo_desk_ctx_end:
!macroend
