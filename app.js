// ============================================================
// LOGTEN IMPORTER - V3
//
// Fonctionnalités :
// - Lecture locale d'un fichier FlightProgram.ics
// - Extraction des vols
// - Extraction des crewcodes
// - Conservation des 5 PNC
// - Sélection d'un seul vol
// - Génération du JSON LogTen
// - Génération de l'URL logten://
// ============================================================


// ============================================================
// VARIABLES GLOBALES
// ============================================================

// Contiendra les vols extraits du fichier ICS
let flights = [];


// Récupération des éléments HTML
const fileInput = document.getElementById("icsFile");
const loadButton = document.getElementById("loadButton");
const importButton = document.getElementById("importButton");

const statusBox = document.getElementById("status");
const tableBody = document.querySelector("#flightsTable tbody");

const previewSection = document.getElementById("previewSection");
const jsonPreview = document.getElementById("jsonPreview");
const logtenUrlPreview = document.getElementById("logtenUrl");
const openLogTenLink = document.getElementById("openLogTenLink");


// ============================================================
// ANALYSE DU FICHIER ICS
// ============================================================

loadButton.addEventListener("click", () => {

    // Vérification qu'un fichier est bien sélectionné
    if (!fileInput.files.length) {

        afficherStatut(
            "Veuillez sélectionner un fichier ICS.",
            "error"
        );

        return;
    }


    const file = fileInput.files[0];

    afficherStatut(
        "Analyse du planning en cours...",
        "info"
    );


    // Lecture locale du fichier
    const reader = new FileReader();


    reader.onload = function(event) {

        try {

            const icsContent = event.target.result;


            // Extraction des vols
            flights = extraireVols(icsContent);


            // Affichage du tableau
            afficherVols(flights);


            // Cache une éventuelle ancienne prévisualisation
            previewSection.hidden = true;


            afficherStatut(
                `${flights.length} vol(s) extrait(s) avec succès.`,
                "success"
            );

        }

        catch (error) {

            console.error(error);

            afficherStatut(
                "Erreur pendant l'analyse : " + error.message,
                "error"
            );
        }
    };


    reader.onerror = function() {

        afficherStatut(
            "Impossible de lire le fichier.",
            "error"
        );
    };


    // Lecture du fichier au format UTF-8
    reader.readAsText(file, "UTF-8");
});


// ============================================================
// EXTRACTION DES VOLS
// ============================================================

function extraireVols(icsContent) {

    const resultats = [];


    // Découpe le fichier en événements VEVENT
    const events = icsContent.split("BEGIN:VEVENT");


    for (const event of events) {


        // ----------------------------------------------------
        // Nous ne conservons que les vols FLT
        // ----------------------------------------------------

        if (!event.includes("CATEGORIES:FLT")) {
            continue;
        }


        // ----------------------------------------------------
        // UID
        //
        // Exemple :
        // UID:MJM#ActId:12726828#CmpId:2437421
        //
        // Cet UID servira de flight_key LogTen.
        // ----------------------------------------------------

        let uid = "";

        const uidMatch = event.match(
            /UID:(.+)/
        );

        if (uidMatch) {
            uid = uidMatch[1].trim();
        }


        // ----------------------------------------------------
        // ActId
        //
        // Il permet de reconnaître plusieurs secteurs
        // appartenant à une même rotation.
        // ----------------------------------------------------

        let actId = "";

        const actIdMatch = uid.match(
            /ActId:(\d+)/
        );

        if (actIdMatch) {
            actId = actIdMatch[1];
        }


        // ----------------------------------------------------
        // SUMMARY
        //
        // Exemple :
        // SUMMARY:TO7282 ORY-BJA(+0100)
        // ----------------------------------------------------

        const summaryMatch = event.match(
            /SUMMARY:\s*([A-Z0-9]+)\s+([A-Z]{3})-([A-Z]{3})/
        );


        if (!summaryMatch) {
            continue;
        }


        const flightNumber = summaryMatch[1];
        const from = summaryMatch[2];
        const to = summaryMatch[3];


        // ----------------------------------------------------
        // DATE ET HEURE DE DÉPART
        //
        // Exemple :
        // 20260811T082000Z
        // ----------------------------------------------------

        let date = "";
        let scheduledOut = "";


        const startMatch = event.match(
            /DTSTART;VALUE=DATE-TIME:(\d{8})T(\d{2})(\d{2})\d{2}Z/
        );


        if (startMatch) {

            const rawDate = startMatch[1];

            const year = rawDate.substring(0, 4);
            const month = rawDate.substring(4, 6);
            const day = rawDate.substring(6, 8);

            date = `${day}/${month}/${year}`;

            scheduledOut =
                startMatch[2] +
                startMatch[3];
        }


        // ----------------------------------------------------
        // DATE ET HEURE D'ARRIVÉE
        // ----------------------------------------------------

        let arrivalDate = "";
        let scheduledIn = "";

        const endMatch = event.match(
            /DTEND;VALUE=DATE-TIME:(\d{8})T(\d{2})(\d{2})\d{2}Z/
        );

        if (endMatch) {

            const rawDate = endMatch[1];

            const year = rawDate.substring(0, 4);
            const month = rawDate.substring(4, 6);
            const day = rawDate.substring(6, 8);

            arrivalDate = `${day}/${month}/${year}`;

            scheduledIn =
                endMatch[2] +
                endMatch[3];
        }


        // ----------------------------------------------------
        // DESCRIPTION
        // ----------------------------------------------------

        let description = "";


        const descriptionMatch = event.match(
            /DESCRIPTION:([\s\S]*?)(?:\r?\nEND:VEVENT)/
        );


        if (descriptionMatch) {

            description = descriptionMatch[1];

            // Transformation des "\n" ICS
            // en vrais retours à la ligne
            description = description.replace(
                /\\n/g,
                "\n"
            );
        }


        // ====================================================
        // ÉQUIPAGE TECHNIQUE
        // ====================================================

        let pic = "";
        let sic = "";


        // Exemple :
        // T:MJM-GED

        const technicalCrewMatch = description.match(
            /T:([A-Z0-9]+)-([A-Z0-9]+)/
        );


        if (technicalCrewMatch) {

            const pilot1 = technicalCrewMatch[1];
            const pilot2 = technicalCrewMatch[2];


            // MJM est toujours le PIC
            if (pilot1 === "MJM") {

                pic = pilot1;
                sic = pilot2;
            }

            else if (pilot2 === "MJM") {

                pic = pilot2;
                sic = pilot1;
            }

            else {

                // Sécurité au cas où le format change
                pic = pilot1;
                sic = pilot2;
            }
        }


        // ====================================================
        // ÉQUIPAGE CABINE
        // ====================================================

        let purser = "";

        let attendant1 = "";
        let attendant2 = "";
        let attendant3 = "";
        let attendant4 = "";


        // Exemple :
        //
        // C:MQS-CSH-GGR-ZRA-YSO

        const cabinCrewMatch = description.match(
            /(?:^|\n)C:([A-Z0-9-]+)/
        );


        if (cabinCrewMatch) {

            const crewCodes =
                cabinCrewMatch[1].split("-");


            // Premier code = Chef de cabine
            purser = crewCodes[0] || "";


            // Quatre codes suivants = PNC
            attendant1 = crewCodes[1] || "";
            attendant2 = crewCodes[2] || "";
            attendant3 = crewCodes[3] || "";
            attendant4 = crewCodes[4] || "";
        }


        // ====================================================
        // CRÉATION DE L'OBJET VOL
        // ====================================================

        resultats.push({

            uid: uid,

            actId: actId,

            date: date,

            arrivalDate: arrivalDate,

            flightNumber: flightNumber,

            from: from,

            to: to,

            scheduledOut: scheduledOut,

            scheduledIn: scheduledIn,

            pic: pic,

            sic: sic,

            purser: purser,

            attendant1: attendant1,

            attendant2: attendant2,

            attendant3: attendant3,

            attendant4: attendant4
        });
    }


    // ========================================================
    // COMPLÉTION DES ÉQUIPAGES
    // ========================================================
    //
    // Certains secteurs ne contiennent pas à nouveau
    // les crewcodes.
    //
    // Nous récupérons alors l'équipage du secteur précédent
    // SI l'ActId est identique.
    // ========================================================

    for (let i = 1; i < resultats.length; i++) {

        const current = resultats[i];
        const previous = resultats[i - 1];


        if (
            current.actId &&
            current.actId === previous.actId
        ) {

            if (!current.pic)
                current.pic = previous.pic;

            if (!current.sic)
                current.sic = previous.sic;

            if (!current.purser)
                current.purser = previous.purser;

            if (!current.attendant1)
                current.attendant1 = previous.attendant1;

            if (!current.attendant2)
                current.attendant2 = previous.attendant2;

            if (!current.attendant3)
                current.attendant3 = previous.attendant3;

            if (!current.attendant4)
                current.attendant4 = previous.attendant4;
        }
    }


    return resultats;
}


// ============================================================
// AFFICHAGE DU TABLEAU
// ============================================================

function afficherVols(listeVols) {

    tableBody.innerHTML = "";


    listeVols.forEach((flight, index) => {

        const row = document.createElement("tr");


        row.innerHTML = `

            <td>
                <input
                    type="checkbox"
                    class="flightCheckbox"
                    data-index="${index}"
                >
            </td>

            <td>${flight.date}</td>

            <td>${flight.flightNumber}</td>

            <td>${flight.from}</td>

            <td>${flight.to}</td>

            <td>${flight.scheduledOut}</td>

            <td>${flight.scheduledIn}</td>

            <td>${flight.pic}</td>

            <td>${flight.sic}</td>

            <td>${flight.purser}</td>

            <td>${flight.attendant1}</td>

            <td>${flight.attendant2}</td>

            <td>${flight.attendant3}</td>

            <td>${flight.attendant4}</td>
        `;


        tableBody.appendChild(row);
    });
}


// ============================================================
// PRÉPARATION DE L'IMPORT LOGTEN
// ============================================================

importButton.addEventListener("click", () => {


    // Récupère toutes les cases cochées
    const selected =
        document.querySelectorAll(
            ".flightCheckbox:checked"
        );


    // --------------------------------------------------------
    // Pour ce premier test :
    // exactement UN vol doit être sélectionné.
    // --------------------------------------------------------

    if (selected.length === 0) {

        afficherStatut(
            "Sélectionnez un vol à importer.",
            "error"
        );

        return;
    }


    if (selected.length > 1) {

        afficherStatut(
            "Pour le premier test, sélectionnez un seul vol.",
            "error"
        );

        return;
    }


    // Index du vol sélectionné
    const index =
        Number(selected[0].dataset.index);


    const flight = flights[index];


    // Création du paquet LogTen
    const packageLogTen =
        creerPackageLogTen(flight);


    // Conversion en JSON
    const json =
        JSON.stringify(
            packageLogTen,
            null,
            2
        );


    // --------------------------------------------------------
    // Création de l'URL LogTen
    //
    // encodeURIComponent protège les caractères spéciaux
    // du JSON lors de son insertion dans l'URL.
    // --------------------------------------------------------

    const url =
        "logten://v2/addEntities?package=" +
        encodeURIComponent(
            JSON.stringify(packageLogTen)
        );


    // Affichage du JSON
    jsonPreview.value = json;


    // Affichage de l'URL
    logtenUrlPreview.value = url;


    // Préparation du lien cliquable
    openLogTenLink.href = url;


    // Affiche la zone de contrôle
    previewSection.hidden = false;


    afficherStatut(
        `Import du vol ${flight.flightNumber} préparé. Vérifiez les données ci-dessous.`,
        "success"
    );


    // Descend automatiquement vers la prévisualisation
    previewSection.scrollIntoView({
        behavior: "smooth"
    });
});


// ============================================================
// CRÉATION DU PAQUET JSON LOGTEN
// ============================================================

function creerPackageLogTen(flight) {


    // --------------------------------------------------------
    // Transformation de 0820 en 08:20
    // --------------------------------------------------------

    const heureDepart =
        flight.scheduledOut.substring(0, 2)
        + ":"
        + flight.scheduledOut.substring(2, 4);


    const heureArrivee =
        flight.scheduledIn.substring(0, 2)
        + ":"
        + flight.scheduledIn.substring(2, 4);


    // --------------------------------------------------------
    // Construction du vol LogTen
    // --------------------------------------------------------

    const entity = {

        // Obligatoire pour identifier le type d'objet
        entity_name: "Flight",


        // Identifiant unique provenant directement du planning
        flight_key: flight.uid,


        // Date du vol
        flight_flightDate: flight.date,


        // Numéro de vol
        flight_flightNumber: flight.flightNumber,


        // Aéroports
        flight_from: flight.from,
        flight_to: flight.to,


        // Horaires planifiés
        flight_scheduledDepartureTime:
            `${flight.date} ${heureDepart}`,

        flight_scheduledArrivalTime:
            `${flight.arrivalDate} ${heureArrivee}`,


        // Équipage technique
        flight_selectedCrewPIC: flight.pic,

        flight_selectedCrewSIC: flight.sic,


        // Chef de cabine
        flight_selectedCrewPurser:
            flight.purser,


        // PNC
        flight_selectedCrewFlightAttendant:
            flight.attendant1,

        flight_selectedCrewFlightAttendant2:
            flight.attendant2,

        flight_selectedCrewFlightAttendant3:
            flight.attendant3,

        flight_selectedCrewFlightAttendant4:
            flight.attendant4
    };


    // --------------------------------------------------------
    // Paquet complet attendu par LogTen
    // --------------------------------------------------------

    return {

        metadata: {

            // Nom qui sera présenté par LogTen
            application: "LogTen Importer",

            version: "1.0",


            // Identifiant stable de notre application
            serviceID:
                "com.maguin.logtenimporter",


            // Format des dates utilisées plus haut
            dateFormat:
                "dd/MM/yyyy",

            dateAndTimeFormat:
                "dd/MM/yyyy HH:mm",


            // Les horaires du fichier ICS sont en Zulu
            timesAreZulu: true,


            // Très important :
            // les valeurs MJM, GED, MQS, etc.
            // doivent être interprétées comme les ID crew
            addCrewUsingID: true
        },


        // Liste des vols à créer
        entities: [
            entity
        ]
    };
}


// ============================================================
// AFFICHAGE DE L'ÉTAT
// ============================================================

function afficherStatut(message, type) {

    statusBox.textContent = message;


    if (type === "success") {

        statusBox.style.background = "#dcfce7";
        statusBox.style.color = "#166534";
    }

    else if (type === "error") {

        statusBox.style.background = "#fee2e2";
        statusBox.style.color = "#991b1b";
    }

    else {

        statusBox.style.background = "#eef2f7";
        statusBox.style.color = "#222";
    }
}