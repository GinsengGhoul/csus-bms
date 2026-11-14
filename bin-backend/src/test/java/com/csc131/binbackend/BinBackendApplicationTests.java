package com.csc131.binbackend;

import com.csc131.binbackend.bins.Bin;
import com.csc131.binbackend.bins.BinService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class BinBackendApplicationTests {
    private BinService service;

    @BeforeEach
    void setUp() {
        service = new BinService();

        service.addBin(
                new Bin(
                        1,
                        "Original location",
                        38.55,
                        -121.75
                )
        );
    }

    @Test
    void contextLoads() {
    }

    @Test
    void updateBinUpdatesBinManagementFields() {
        Bin updated = new Bin(
                1,
                "Updated location",
                38.56,
                -121.76
        );

        Bin result = service.updateBin(1, updated);

        assertEquals(
                "Updated location",
                result.getDescription()
        );
        assertEquals(38.56, result.getLat());
        assertEquals(-121.76, result.getLon());
        assertEquals("updateBin", result.getLastAction());
        assertEquals("BinService", result.getLastModifiedBy());
        assertNotNull(result.getLastModifiedAt());
    }

    @Test
    void updateBinRejectsNullAndMismatchedBins() {
        assertThrows(
                IllegalArgumentException.class,
                () -> service.updateBin(1, null)
        );

        Bin wrongId = new Bin(
                2,
                "Wrong bin",
                38.55,
                -121.75
        );

        assertThrows(
                IllegalArgumentException.class,
                () -> service.updateBin(1, wrongId)
        );
    }

    @Test
    void setBinActiveChangesStateAndRecordsAction() {
        Bin result = service.setBinActive(1, false);

        assertFalse(result.isActive());
        assertEquals(
                "deactivateBin",
                result.getLastAction()
        );
        assertNotNull(result.getLastModifiedAt());

        result = service.setBinActive(1, true);

        assertTrue(result.isActive());
        assertEquals(
                "activateBin",
                result.getLastAction()
        );
    }

    @Test
    void relocateBinUpdatesLocationAndRecordsAction() {
        Bin result = service.relocateBin(
                1,
                "New location",
                39.10,
                -120.25
        );

        assertEquals(
                "New location",
                result.getDescription()
        );
        assertEquals(39.10, result.getLat());
        assertEquals(-120.25, result.getLon());
        assertEquals(
                "relocateBin",
                result.getLastAction()
        );
        assertNotNull(result.getLastModifiedAt());
    }

    @Test
    void binManagementMethodsRejectMissingBins() {
        Bin update = new Bin(
                99,
                "Missing",
                38.55,
                -121.75
        );

        assertThrows(
                IllegalArgumentException.class,
                () -> service.updateBin(99, update)
        );

        assertThrows(
                IllegalArgumentException.class,
                () -> service.setBinActive(99, true)
        );

        assertThrows(
                IllegalArgumentException.class,
                () -> service.relocateBin(
                        99,
                        "Missing",
                        38.55,
                        -121.75
                )
        );
    }

    @Test
    void relocateBinRejectsInvalidLocationData() {
        assertThrows(
                IllegalArgumentException.class,
                () -> service.relocateBin(
                        1,
                        "",
                        38.55,
                        -121.75
                )
        );

        assertThrows(
                IllegalArgumentException.class,
                () -> service.relocateBin(
                        1,
                        "Invalid latitude",
                        91,
                        -121.75
                )
        );

        assertThrows(
                IllegalArgumentException.class,
                () -> service.relocateBin(
                        1,
                        "Invalid longitude",
                        38.55,
                        181
                )
        );
    }
}