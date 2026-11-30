-- flow deinstallieren (Panel aus After Effects & Premiere Pro entfernen)
on run
	set homePath to POSIX path of (path to home folder)
	set userExt to homePath & "Library/Application Support/Adobe/CEP/extensions/lab.uniquebaby.ubflow"
	set sysExt to "/Library/Application Support/Adobe/CEP/extensions/lab.uniquebaby.ubflow"
	set dataDir to homePath & "Library/Application Support/UBFlow"
	try
		display dialog "flow aus After Effects und Premiere Pro entfernen?" & return & return & "Deine Presets, Favoriten und Shortcuts bleiben erhalten – du kannst sie gleich mitlöschen." buttons {"Abbrechen", "Deinstallieren"} default button "Deinstallieren" cancel button "Abbrechen" with title "flow deinstallieren" with icon note
	on error
		return
	end try
	try
		do shell script "rm -rf " & quoted form of userExt
		do shell script "rm -rf " & quoted form of sysExt & "; pkgutil --forget de.uniquebaby.ubflow.panel >/dev/null 2>&1; true" with administrator privileges
	on error errMsg
		display dialog "Das hat nicht geklappt: " & errMsg buttons {"OK"} default button "OK" with title "flow deinstallieren" with icon stop
		return
	end try
	set delData to false
	try
		set r to display dialog "flow ist entfernt." & return & return & "Auch deine Presets und Shortcuts löschen?" buttons {"Behalten", "Löschen"} default button "Behalten" with title "flow deinstallieren" with icon note
		if button returned of r is "Löschen" then set delData to true
	end try
	if delData then do shell script "rm -rf " & quoted form of dataDir
	display dialog "Fertig – flow ist deinstalliert. Starte Adobe neu, damit das Panel aus dem Menü verschwindet." buttons {"OK"} default button "OK" with title "flow deinstallieren" with icon note
end run
