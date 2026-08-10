// ============================================================
// LOGTEN IMPORTER - V0.3
//
// Fonctionnalités :
//
// - Lecture locale de FlightProgram.ics
// - Tentative de récupération directe depuis Transavia
// - Extraction des vols FLT
// - Extraction des crewcodes
// - Complétion des équipages
// - Sélection multiple
// - Import multiple vers LogTen
//
// ============================================================


// ============================================================
// CONFIGURATION
// ============================================================


// Adresse permettant de récupérer directement le fichier ICS
// depuis CrewWebPlus / Transavia.

const TRANSAVIA_ICS_URL =
    "https://planning.to.aero/FlightProgram/GetICS";



// ============================================================
// VARIABLES GLOBALES
// ============================================================


// Tableau contenant tous les vols extraits.

let flights = [];



// ============================================================
// ÉLÉMENTS HTML
// ============================================================


const fileInput =
    document.getElementById("icsFile");


const loadButton =
    document.getElementById("loadButton");


const transaviaButton =
    document.getElementById("transaviaButton");


const importButton =
    document.getElementById("importButton");


const statusBox =
    document.getElementById("status");


const tableBody =
    document.querySelector("#flightsTable tbody");


const selectAllCheckbox =
    document.getElementById("selectAll");


const selectionCount =
    document.getElementById("selectionCount");


const previewSection =
    document.getElementById("previewSection");


const previewSummary =
    document.getElementById("previewSummary");


const jsonPreview =
    document.getElementById("jsonPreview");


const logtenUrlPreview =
    document.getElementById("logtenUrl");


const openLogTenLink =
    document.getElementById("openLogTenLink");



// ============================================================
// FONCTION COMMUNE : TRAITER UN CONTENU ICS
// ============================================================
//
// Cette fonction est utilisée :
//
// - lorsque le fichier vient du disque
// - lorsque le fichier vient directement de Transavia
//
// Cela évite de dupliquer le code.
// ============================================================


function traiterICS(icsContent, origine) {


    // Vérification élémentaire :
    // un fichier ICS correct doit contenir BEGIN:VCALENDAR.

    if (!icsContent.includes("BEGIN:VCALENDAR")) {

        throw new Error(
            "Le contenu reçu ne semble pas être un fichier ICS valide."
        );
    }


    // Extraction des vols.

    flights =
        extraireVols(icsContent);


    // Affichage.

    afficherVols(flights);


    // Réinitialisation de la sélection.

    selectAllCheckbox.checked =
        false;


    selectAllCheckbox.indeterminate =
        false;


    mettreAJourCompteurSelection();


    // Efface une éventuelle ancienne prévisualisation LogTen.

    previewSection.hidden =
        true;


    // Message final.

    afficherStatut(
        `${flights.length} vol(s) extrait(s) avec succès depuis ${origine}.`,
        "success"
    );
}



// ============================================================
// OPTION 1 : CHARGEMENT D'UN FICHIER LOCAL
// ============================================================


loadButton.addEventListener("click", () => {


    // Vérifie qu'un fichier a été choisi.

    if (!fileInput.files.length) {

        afficherStatut(
            "Veuillez sélectionner un fichier ICS.",
            "error"
        );

        return;
    }


    const file =
        fileInput.files[0];


    afficherStatut(
        "Lecture du fichier local en cours...",
        "info"
    );


    const reader =
        new FileReader();


    reader.onload =
        function(event) {


            try {


                const icsContent =
                    event.target.result;


                traiterICS(
                    icsContent,
                    "le fichier local"
                );


            }

            catch (error) {


                console.error(error);


                afficherStatut(
                    "Erreur pendant l'analyse : " +
                    error.message,
                    "error"
                );
            }
        };


    reader.onerror =
        function() {


            afficherStatut(
                "Impossible de lire le fichier.",
                "error"
            );
        };


    // Lecture locale.
    // Le fichier ne quitte pas l'appareil.

    reader.readAsText(
        file,
        "UTF-8"
    );
});



// ============================================================
// OPTION 2 : CHARGEMENT DIRECT DEPUIS TRANSAVIA
// ============================================================
//
// Le navigateur tente d'utiliser la session Transavia / Okta
// déjà ouverte.
//
// IMPORTANT :
//
// Cette fonction peut être bloquée par les règles CORS
// du serveur planning.to.aero.
//
// Dans ce cas, ce n'est pas une erreur de notre programme.
// Le bouton "Télécharger le fichier ICS" reste utilisable.
//
// ============================================================


transaviaButton.addEventListener(
    "click",
    async () => {


        afficherStatut(
            "Connexion au planning Transavia...",
            "info"
        );


        // Empêche un double clic pendant le téléchargement.

        transaviaButton.disabled =
            true;


        transaviaButton.textContent =
            "Chargement...";


        try {


            // ------------------------------------------------
            // Requête vers CrewWebPlus
            // ------------------------------------------------
            //
            // credentials:"include" demande au navigateur
            // d'utiliser les cookies de connexion existants.
            //
            // ------------------------------------------------

            const response =
                await fetch(
                    TRANSAVIA_ICS_URL,
                    {

                        method:
                            "GET",

                        credentials:
                            "include",

                        cache:
                            "no-store"
                    }
                );


            // ------------------------------------------------
            // Vérification HTTP
            // ------------------------------------------------

            if (!response.ok) {

                throw new Error(
                    `Erreur HTTP ${response.status}`
                );
            }


            // Lecture du contenu reçu.

            const content =
                await response.text();


            // ------------------------------------------------
            // Vérifie que nous avons réellement reçu un ICS.
            //
            // Si la session Okta n'est plus valide,
            // le serveur peut éventuellement retourner
            // une page HTML de connexion.
            // ------------------------------------------------

            if (
                !content.includes(
                    "BEGIN:VCALENDAR"
                )
            ) {

                throw new Error(
                    "Le serveur n'a pas retourné un planning ICS. " +
                    "Votre session Transavia est peut-être expirée."
                );
            }


            // ------------------------------------------------
            // Analyse directe du planning.
            //
            // Aucun téléchargement manuel nécessaire.
            // ------------------------------------------------

            traiterICS(
                content,
                "Transavia"
            );

        }


        catch (error) {


            console.error(
                "Chargement Transavia impossible :",
                error
            );


            // ------------------------------------------------
            // Message explicite.
            //
            // Une erreur "Failed to fetch" indiquera
            // probablement un blocage CORS du navigateur.
            // ------------------------------------------------

            afficherStatut(
                "Impossible de lire directement le planning Transavia. " +
                "Cela peut être dû aux règles de sécurité CORS ou à une session expirée. " +
                "Utilisez le bouton « Télécharger le fichier ICS » puis chargez-le localement.",
                "error"
            );

        }


        finally {


            // Réactive le bouton.

            transaviaButton.disabled =
                false;


            transaviaButton.textContent =
                "Charger depuis Transavia";
        }

    }
);



// ============================================================
// EXTRACTION DES VOLS
// ============================================================


function extraireVols(icsContent) {


    const resultats =
        [];


    // Découpe le calendrier en événements VEVENT.

    const events =
        icsContent.split(
            "BEGIN:VEVENT"
        );


    for (
        const event
        of events
    ) {


        // ----------------------------------------------------
        // Uniquement les vols FLT.
        // ----------------------------------------------------

        if (
            !event.includes(
                "CATEGORIES:FLT"
            )
        ) {

            continue;
        }


        // ----------------------------------------------------
        // Ignore les événements annulés.
        // ----------------------------------------------------

        if (
            event.includes(
                "STATUS:CANCELLED"
            )
        ) {

            continue;
        }


        // ====================================================
        // UID
        // ====================================================


        let uid =
            "";


        const uidMatch =
            event.match(
                /UID:(.+)/
            );


        if (uidMatch) {

            uid =
                uidMatch[1].trim();
        }



        // ====================================================
        // ActId
        // ====================================================


        let actId =
            "";


        const actIdMatch =
            uid.match(
                /ActId:(\d+)/
            );


        if (actIdMatch) {

            actId =
                actIdMatch[1];
        }



        // ====================================================
        // SUMMARY
        //
        // Exemple :
        //
        // SUMMARY:TO7282 ORY-BJA(+0100)
        // ====================================================


        const summaryMatch =
            event.match(
                /SUMMARY:\s*([A-Z0-9]+)\s+([A-Z]{3})-([A-Z]{3})/
            );


        if (!summaryMatch) {

            continue;
        }


        const flightNumber =
            summaryMatch[1];


        const from =
            summaryMatch[2];


        const to =
            summaryMatch[3];



        // ====================================================
        // DÉPART
        // ====================================================


        let date =
            "";


        let scheduledOut =
            "";


        const startMatch =
            event.match(
                /DTSTART;VALUE=DATE-TIME:(\d{8})T(\d{2})(\d{2})\d{2}Z/
            );


        if (startMatch) {


            const rawDate =
                startMatch[1];


            const year =
                rawDate.substring(
                    0,
                    4
                );


            const month =
                rawDate.substring(
                    4,
                    6
                );


            const day =
                rawDate.substring(
                    6,
                    8
                );


            date =
                `${day}/${month}/${year}`;


            scheduledOut =
                startMatch[2] +
                startMatch[3];
        }



        // ====================================================
        // ARRIVÉE
        // ====================================================


        let arrivalDate =
            "";


        let scheduledIn =
            "";


        const endMatch =
            event.match(
                /DTEND;VALUE=DATE-TIME:(\d{8})T(\d{2})(\d{2})\d{2}Z/
            );


        if (endMatch) {


            const rawDate =
                endMatch[1];


            const year =
                rawDate.substring(
                    0,
                    4
                );


            const month =
                rawDate.substring(
                    4,
                    6
                );


            const day =
                rawDate.substring(
                    6,
                    8
                );


            arrivalDate =
                `${day}/${month}/${year}`;


            scheduledIn =
                endMatch[2] +
                endMatch[3];
        }



        // ====================================================
        // DESCRIPTION
        // ====================================================


        let description =
            "";


        const descriptionMatch =
            event.match(
                /DESCRIPTION:([\s\S]*?)(?:\r?\nEND:VEVENT)/
            );


        if (descriptionMatch) {


            description =
                descriptionMatch[1];


            // Conversion des "\n" ICS.

            description =
                description.replace(
                    /\\n/g,
                    "\n"
                );
        }



        // ====================================================
        // PILOTES
        // ====================================================


        let pic =
            "";


        let sic =
            "";


        const technicalCrewMatch =
            description.match(
                /T:([A-Z0-9]+)-([A-Z0-9]+)/
            );


        if (technicalCrewMatch) {


            const pilot1 =
                technicalCrewMatch[1];


            const pilot2 =
                technicalCrewMatch[2];


            // MJM est le PIC.

            if (
                pilot1 === "MJM"
            ) {


                pic =
                    pilot1;


                sic =
                    pilot2;
            }


            else if (
                pilot2 === "MJM"
            ) {


                pic =
                    pilot2;


                sic =
                    pilot1;
            }


            else {


                pic =
                    pilot1;


                sic =
                    pilot2;
            }
        }



        // ====================================================
        // ÉQUIPAGE CABINE
        // ====================================================


        let purser =
            "";


        let attendant1 =
            "";


        let attendant2 =
            "";


        let attendant3 =
            "";


        let attendant4 =
            "";


        const cabinCrewMatch =
            description.match(
                /(?:^|\n)C:([A-Z0-9-]+)/
            );


        if (cabinCrewMatch) {


            const crewCodes =
                cabinCrewMatch[1]
                    .split("-");


            purser =
                crewCodes[0] || "";


            attendant1 =
                crewCodes[1] || "";


            attendant2 =
                crewCodes[2] || "";


            attendant3 =
                crewCodes[3] || "";


            attendant4 =
                crewCodes[4] || "";
        }



        // ====================================================
        // AJOUT DU VOL
        // ====================================================


        resultats.push({

            uid:
                uid,

            actId:
                actId,

            date:
                date,

            arrivalDate:
                arrivalDate,

            flightNumber:
                flightNumber,

            from:
                from,

            to:
                to,

            scheduledOut:
                scheduledOut,

            scheduledIn:
                scheduledIn,

            pic:
                pic,

            sic:
                sic,

            purser:
                purser,

            attendant1:
                attendant1,

            attendant2:
                attendant2,

            attendant3:
                attendant3,

            attendant4:
                attendant4
        });
    }



    // ========================================================
    // COMPLÉTION DES ÉQUIPAGES
    // ========================================================


    for (
        let i = 1;
        i < resultats.length;
        i++
    ) {


        const current =
            resultats[i];


        const previous =
            resultats[i - 1];


        // Même ActId = même rotation.

        if (
            current.actId &&
            current.actId === previous.actId
        ) {


            if (!current.pic)
                current.pic =
                    previous.pic;


            if (!current.sic)
                current.sic =
                    previous.sic;


            if (!current.purser)
                current.purser =
                    previous.purser;


            if (!current.attendant1)
                current.attendant1 =
                    previous.attendant1;


            if (!current.attendant2)
                current.attendant2 =
                    previous.attendant2;


            if (!current.attendant3)
                current.attendant3 =
                    previous.attendant3;


            if (!current.attendant4)
                current.attendant4 =
                    previous.attendant4;
        }
    }


    return resultats;
}



// ============================================================
// AFFICHAGE DU TABLEAU
// ============================================================


function afficherVols(listeVols) {


    tableBody.innerHTML =
        "";


    listeVols.forEach(
        (flight, index) => {


            const row =
                document.createElement(
                    "tr"
                );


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


            tableBody.appendChild(
                row
            );
        }
    );


    // Événement sur chaque case individuelle.

    document
        .querySelectorAll(
            ".flightCheckbox"
        )
        .forEach(
            checkbox => {


                checkbox.addEventListener(
                    "change",
                    mettreAJourCompteurSelection
                );
            }
        );
}



// ============================================================
// TOUT SÉLECTIONNER
// ============================================================


selectAllCheckbox.addEventListener(
    "change",
    () => {


        const checkboxes =
            document.querySelectorAll(
                ".flightCheckbox"
            );


        checkboxes.forEach(
            checkbox => {


                checkbox.checked =
                    selectAllCheckbox.checked;
            }
        );


        mettreAJourCompteurSelection();
    }
);



// ============================================================
// COMPTEUR DE SÉLECTION
// ============================================================


function mettreAJourCompteurSelection() {


    const all =
        document.querySelectorAll(
            ".flightCheckbox"
        );


    const selected =
        document.querySelectorAll(
            ".flightCheckbox:checked"
        );


    const nombre =
        selected.length;


    if (nombre === 0) {


        selectionCount.textContent =
            "0 vol sélectionné";
    }


    else if (nombre === 1) {


        selectionCount.textContent =
            "1 vol sélectionné";
    }


    else {


        selectionCount.textContent =
            `${nombre} vols sélectionnés`;
    }



    // État de la case "Tout sélectionner".


    if (all.length === 0) {


        selectAllCheckbox.checked =
            false;


        selectAllCheckbox.indeterminate =
            false;


        return;
    }


    if (nombre === 0) {


        selectAllCheckbox.checked =
            false;


        selectAllCheckbox.indeterminate =
            false;
    }


    else if (
        nombre === all.length
    ) {


        selectAllCheckbox.checked =
            true;


        selectAllCheckbox.indeterminate =
            false;
    }


    else {


        selectAllCheckbox.checked =
            false;


        selectAllCheckbox.indeterminate =
            true;
    }
}



// ============================================================
// IMPORT DES VOLS
// ============================================================


importButton.addEventListener(
    "click",
    () => {


        const selectedCheckboxes =
            document.querySelectorAll(
                ".flightCheckbox:checked"
            );


        if (
            selectedCheckboxes.length === 0
        ) {


            afficherStatut(
                "Sélectionnez au moins un vol à importer.",
                "error"
            );


            return;
        }



        // Récupère les vols cochés.


        const selectedFlights =
            Array.from(
                selectedCheckboxes
            )
            .map(
                checkbox => {


                    const index =
                        Number(
                            checkbox.dataset.index
                        );


                    return flights[index];
                }
            );



        // Création des entités LogTen.


        const entities =
            selectedFlights.map(
                creerEntiteLogTen
            );



        // ====================================================
        // PAQUET LOGTEN
        // ====================================================


        const packageLogTen = {


            metadata: {


                application:
                    "LogTen Importer",


                version:
                    "0.3",


                serviceID:
                    "com.maguin.logtenimporter",


                dateFormat:
                    "dd/MM/yyyy",


                dateAndTimeFormat:
                    "dd/MM/yyyy HH:mm",


                timesAreZulu:
                    true,


                addCrewUsingID:
                    true
            },


            entities:
                entities
        };



        // JSON compact.


        const jsonCompact =
            JSON.stringify(
                packageLogTen
            );



        // JSON lisible.


        const jsonLisible =
            JSON.stringify(
                packageLogTen,
                null,
                2
            );



        // ====================================================
        // URL LOGTEN
        // ====================================================


        const url =
            "logten://v2/addEntities?package=" +
            encodeURIComponent(
                jsonCompact
            );



        // Prévisualisation.


        jsonPreview.value =
            jsonLisible;


        logtenUrlPreview.value =
            url;


        openLogTenLink.href =
            url;


        previewSummary.textContent =
            `${selectedFlights.length} vol(s) prêt(s) à être importé(s) dans LogTen.`;


        previewSection.hidden =
            false;



        afficherStatut(
            `${selectedFlights.length} vol(s) prêt(s) pour l'import LogTen.`,
            "success"
        );



        previewSection.scrollIntoView({
            behavior:
                "smooth"
        });
    }
);



// ============================================================
// CRÉATION D'UNE ENTITÉ LOGTEN
// ============================================================


function creerEntiteLogTen(flight) {


    // Conversion 0820 -> 08:20.


    const heureDepart =
        flight.scheduledOut.substring(
            0,
            2
        )
        +
        ":"
        +
        flight.scheduledOut.substring(
            2,
            4
        );


    const heureArrivee =
        flight.scheduledIn.substring(
            0,
            2
        )
        +
        ":"
        +
        flight.scheduledIn.substring(
            2,
            4
        );



    const entity = {


        entity_name:
            "Flight",


        flight_key:
            flight.uid,


        flight_flightDate:
            flight.date,


        flight_flightNumber:
            flight.flightNumber,


        flight_from:
            flight.from,


        flight_to:
            flight.to,


        flight_scheduledDepartureTime:
            `${flight.date} ${heureDepart}`,


        flight_scheduledArrivalTime:
            `${flight.arrivalDate} ${heureArrivee}`
    };



    // Équipage.


    if (flight.pic) {


        entity.flight_selectedCrewPIC =
            flight.pic;
    }


    if (flight.sic) {


        entity.flight_selectedCrewSIC =
            flight.sic;
    }


    if (flight.purser) {


        entity.flight_selectedCrewPurser =
            flight.purser;
    }


    if (flight.attendant1) {


        entity.flight_selectedCrewFlightAttendant =
            flight.attendant1;
    }


    if (flight.attendant2) {


        entity.flight_selectedCrewFlightAttendant2 =
            flight.attendant2;
    }


    if (flight.attendant3) {


        entity.flight_selectedCrewFlightAttendant3 =
            flight.attendant3;
    }


    if (flight.attendant4) {


        entity.flight_selectedCrewFlightAttendant4 =
            flight.attendant4;
    }


    return entity;
}



// ============================================================
// AFFICHAGE DE L'ÉTAT
// ============================================================


function afficherStatut(
    message,
    type
) {


    statusBox.textContent =
        message;


    if (
        type === "success"
    ) {


        statusBox.style.background =
            "#dcfce7";


        statusBox.style.color =
            "#166534";
    }


    else if (
        type === "error"
    ) {


        statusBox.style.background =
            "#fee2e2";


        statusBox.style.color =
            "#991b1b";
    }


    else {


        statusBox.style.background =
            "#eef2f7";


        statusBox.style.color =
            "#222";
    }
}